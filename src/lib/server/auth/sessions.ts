import { createHash, randomBytes } from 'node:crypto';
import { getDatabase, registerDatabaseCloseHook } from '#lib/server/db/driver.js';
import { privateConfig } from '#lib/server/config/private.js';

export const SESSION_COOKIE = 'mapme_session';
const SESSION_TOUCH_INTERVAL_MS = 15 * 60 * 1000;
const SESSION_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
const SESSION_CACHE_MAX_ENTRIES = 1000;
let nextCleanupAt = 0;

interface CachedSession {
  passwordFingerprint: string;
  expiresAtMs: number;
  lastSeenAtMs: number;
}

const sessionCache = new Map<string, CachedSession>();
let cachedPasswordHash = '';
let cachedPasswordFingerprint = '';

registerDatabaseCloseHook(() => {
  sessionCache.clear();
  nextCleanupAt = 0;
});

export function sha256(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

function passwordFingerprint(passwordHash: string): string {
  if (passwordHash === cachedPasswordHash && cachedPasswordFingerprint) {
    return cachedPasswordFingerprint;
  }
  const fingerprint = sha256(passwordHash);
  cachedPasswordHash = passwordHash;
  cachedPasswordFingerprint = fingerprint;
  return fingerprint;
}

function rememberSession(tokenHash: string, entry: CachedSession): void {
  if (sessionCache.size >= SESSION_CACHE_MAX_ENTRIES && !sessionCache.has(tokenHash)) {
    const oldest = sessionCache.keys().next().value;
    if (oldest !== undefined) sessionCache.delete(oldest);
  }
  sessionCache.set(tokenHash, entry);
}

export function createSession(passwordHash: string): { token: string; expiresAt: Date } {
  const token = randomBytes(32).toString('base64url');
  const nowMs = Date.now();
  const now = new Date(nowMs);
  const expiresAtMs = nowMs + privateConfig.authSessionTtlDays * 86_400_000;
  const expiresAt = new Date(expiresAtMs);
  const tokenHash = sha256(token);
  const fingerprint = passwordFingerprint(passwordHash);
  const database = getDatabase();
  database
    .prepare(
      `INSERT INTO auth_sessions
         (token_hash, password_fingerprint, created_at, expires_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(tokenHash, fingerprint, now.toISOString(), expiresAt.toISOString(), now.toISOString());
  rememberSession(tokenHash, {
    passwordFingerprint: fingerprint,
    expiresAtMs,
    lastSeenAtMs: nowMs
  });
  return { token, expiresAt };
}

export function validateSession(token: string, passwordHash: string): boolean {
  if (token.length < 32 || token.length > 100) return false;
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  if (nowMs >= nextCleanupAt) {
    getDatabase().prepare('DELETE FROM auth_sessions WHERE expires_at <= ?').run(now);
    nextCleanupAt = nowMs + SESSION_CLEANUP_INTERVAL_MS;
  }
  const tokenHash = sha256(token);
  const fingerprint = passwordFingerprint(passwordHash);
  const cached = sessionCache.get(tokenHash);
  if (cached) {
    if (cached.passwordFingerprint !== fingerprint || cached.expiresAtMs <= nowMs) {
      sessionCache.delete(tokenHash);
      return false;
    }
    if (nowMs - cached.lastSeenAtMs >= SESSION_TOUCH_INTERVAL_MS) {
      getDatabase()
        .prepare('UPDATE auth_sessions SET last_seen_at = ? WHERE token_hash = ?')
        .run(now, tokenHash);
      cached.lastSeenAtMs = nowMs;
    }
    return true;
  }

  const database = getDatabase();
  const row = database
    .prepare(
      `SELECT token_hash, expires_at, last_seen_at
       FROM auth_sessions
       WHERE token_hash = ? AND password_fingerprint = ? AND expires_at > ?`
    )
    .get(tokenHash, fingerprint, now) as
    { token_hash: string; expires_at: string; last_seen_at: string } | undefined;
  if (!row) return false;
  const lastSeenAt = Date.parse(row.last_seen_at);
  let effectiveLastSeenAt = Number.isFinite(lastSeenAt) ? lastSeenAt : nowMs;
  if (!Number.isFinite(lastSeenAt) || nowMs - lastSeenAt >= SESSION_TOUCH_INTERVAL_MS) {
    database
      .prepare('UPDATE auth_sessions SET last_seen_at = ? WHERE token_hash = ?')
      .run(now, tokenHash);
    effectiveLastSeenAt = nowMs;
  }
  const expiresAtMs = Date.parse(row.expires_at);
  if (Number.isFinite(expiresAtMs)) {
    rememberSession(tokenHash, {
      passwordFingerprint: fingerprint,
      expiresAtMs,
      lastSeenAtMs: effectiveLastSeenAt
    });
  }
  return true;
}

export function deleteSession(token: string): void {
  const tokenHash = sha256(token);
  sessionCache.delete(tokenHash);
  getDatabase().prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(tokenHash);
}

export function clearSessions(): void {
  sessionCache.clear();
  getDatabase().exec('DELETE FROM auth_sessions');
}
