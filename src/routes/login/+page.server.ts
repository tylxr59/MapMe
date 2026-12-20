import { fail, redirect, type Actions } from '@sveltejs/kit';
import { getAppConfig } from '#lib/server/config/app.js';
import { verifyPassword } from '#lib/server/auth/password.js';
import {
  clearLoginFailures,
  loginClientKey,
  loginRateLimit,
  recordLoginFailure
} from '#lib/server/auth/rate-limit.js';
import { createSession, SESSION_COOKIE } from '#lib/server/auth/sessions.js';
import { safeLocalRedirect } from '#lib/server/security/redirect.js';

export const actions = {
  default: async (event) => {
    const { t } = event.locals.i18n;
    const config = getAppConfig();
    if (!config || config.authMode !== 'password') {
      return fail(400, { message: t('login.disabled') });
    }
    let ip = 'unknown';
    try {
      ip = event.getClientAddress();
    } catch {
      // Tests and local previews may not provide an address.
    }
    const clientKey = loginClientKey(ip, event.request.headers.get('user-agent'));
    const limit = loginRateLimit(clientKey);
    if (!limit.allowed) {
      return fail(429, {
        message: t('login.rateLimited', { count: limit.retryAfterSeconds })
      });
    }
    const form = await event.request.formData();
    const password = String(form.get('password') ?? '');
    if (!(await verifyPassword(password, config.passwordHash))) {
      recordLoginFailure(clientKey);
      return fail(400, { message: t('login.incorrect') });
    }
    clearLoginFailures(clientKey);
    const session = createSession(config.passwordHash);
    event.cookies.set(SESSION_COOKIE, session.token, {
      path: '/',
      httpOnly: true,
      secure: config.origin.startsWith('https://'),
      sameSite: 'lax',
      expires: session.expiresAt
    });
    const returnTo = safeLocalRedirect(event.url.searchParams.get('returnTo'), event.url.origin);
    throw redirect(303, returnTo);
  }
} satisfies Actions;
