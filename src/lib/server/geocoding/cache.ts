import { createHash } from 'node:crypto';
import { getDatabase, registerDatabaseCloseHook } from '#lib/server/db/driver.js';
import { privateConfig } from '#lib/server/config/private.js';
import type { GeocodingResult } from './provider';

const CACHE_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
const endpointFingerprint = createHash('sha256')
  .update(privateConfig.geocodingUrl)
  .digest('hex')
  .slice(0, 16);
let nextCleanupAt = 0;

registerDatabaseCloseHook(() => {
  nextCleanupAt = 0;
});

function key(kind: 'forward' | 'reverse', normalizedQuery: string): string {
  return createHash('sha256')
    .update(
      `${privateConfig.geocodingProvider}\0${endpointFingerprint}\0${kind}\0${normalizedQuery}`
    )
    .digest('hex');
}

export function getCachedGeocoding(
  kind: 'forward' | 'reverse',
  normalizedQuery: string
): GeocodingResult[] | null {
  const database = getDatabase();
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  if (nowMs >= nextCleanupAt) {
    database.prepare('DELETE FROM geocoding_cache WHERE expires_at <= ?').run(now);
    nextCleanupAt = nowMs + CACHE_CLEANUP_INTERVAL_MS;
  }
  const row = database
    .prepare(
      `SELECT response_json
       FROM geocoding_cache
       WHERE cache_key = ? AND expires_at > ?`
    )
    .get(key(kind, normalizedQuery), now) as { response_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.response_json) as GeocodingResult[];
  } catch {
    return null;
  }
}

export function cacheGeocoding(
  kind: 'forward' | 'reverse',
  normalizedQuery: string,
  request: Record<string, unknown>,
  results: GeocodingResult[]
): void {
  if (results.length === 0) return;
  const now = new Date();
  const expires = new Date(now.getTime() + privateConfig.geocodingCacheTtlDays * 86_400_000);
  getDatabase()
    .prepare(
      `INSERT OR REPLACE INTO geocoding_cache (
         cache_key, provider, endpoint_fingerprint, request_kind, normalized_query,
         request_json, response_json, result_count, created_at, expires_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      key(kind, normalizedQuery),
      privateConfig.geocodingProvider,
      endpointFingerprint,
      kind,
      normalizedQuery,
      JSON.stringify(request),
      JSON.stringify(results),
      results.length,
      now.toISOString(),
      expires.toISOString()
    );
}
