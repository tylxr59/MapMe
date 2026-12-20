import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
import { privateConfig } from '#lib/server/config/private.js';
import { getAppConfig, requestOrigin } from '#lib/server/config/app.js';
import { getDatabase } from '#lib/server/db/driver.js';
import { initializeStorage, cleanupStaging } from '#lib/server/storage/paths.js';
import { SESSION_COOKIE, validateSession } from '#lib/server/auth/sessions.js';
import { proxyIdentity } from '#lib/server/auth/proxy.js';
import { htmlLang, isLocale, LOCALE_COOKIE, locales, negotiateLocale } from '#lib/i18n/locales.js';
import { getTranslator } from '#lib/server/i18n.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const FORM_CONTENT_TYPES = new Set([
  'application/x-www-form-urlencoded',
  'multipart/form-data',
  'text/plain'
]);
const tileOrigin = (() => {
  if (privateConfig.tileProxyEnabled) return '';
  try {
    return new URL(privateConfig.tileUrl.replaceAll(/\{[a-z]\}/g, '0')).origin;
  } catch {
    return 'https:';
  }
})();

export const init: ServerInit = async () => {
  await initializeStorage();
  await cleanupStaging();
  getDatabase();
};

function isPublicPath(pathname: string): boolean {
  return (
    pathname === '/login' ||
    pathname === '/healthz' ||
    pathname.startsWith('/_app/') ||
    pathname === '/favicon.svg' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/service-worker.js' ||
    pathname.startsWith('/icons/')
  );
}

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.authenticated = false;
  event.locals.identity = null;
  event.locals.sessionToken = null;
  const savedLocale = event.cookies.get(LOCALE_COOKIE);
  event.locals.localePreference = isLocale(savedLocale) ? savedLocale : null;
  const locale =
    event.locals.localePreference ?? negotiateLocale(event.request.headers.get('accept-language'));
  event.locals.i18n = getTranslator(locale);
  const appConfig = getAppConfig();
  const requestMethod = event.request.method.toUpperCase();
  const contentType = event.request.headers.get('content-type')?.split(';', 1)[0]?.trim() ?? '';
  if (
    MUTATING_METHODS.has(requestMethod) &&
    FORM_CONTENT_TYPES.has(contentType) &&
    event.request.headers.get('origin') !== (appConfig?.origin ?? requestOrigin(event.request))
  ) {
    return new Response(`Cross-site ${requestMethod} form submissions are forbidden`, {
      status: 403
    });
  }

  if (!appConfig) {
    if (
      event.url.pathname !== '/setup' &&
      event.url.pathname !== '/healthz' &&
      !event.url.pathname.startsWith('/_app/') &&
      event.url.pathname !== '/favicon.svg' &&
      event.url.pathname !== '/manifest.webmanifest' &&
      event.url.pathname !== '/service-worker.js' &&
      !event.url.pathname.startsWith('/icons/')
    ) {
      if (event.url.pathname.startsWith('/api/')) {
        return Response.json(
          { error: event.locals.i18n.t('error.setupRequired') },
          { status: 503 }
        );
      }
      throw redirect(303, '/setup');
    }
  } else if (event.url.pathname === '/setup') {
    throw redirect(303, '/');
  } else if (appConfig.authMode === 'none') {
    event.locals.authenticated = true;
    event.locals.identity = 'administrator';
  } else if (appConfig.authMode === 'password') {
    const token = event.cookies.get(SESSION_COOKIE) ?? '';
    if (token && validateSession(token, appConfig.passwordHash)) {
      event.locals.authenticated = true;
      event.locals.identity = 'administrator';
      event.locals.sessionToken = token;
    }
  } else {
    let address: string;
    try {
      address = event.getClientAddress();
    } catch {
      address = dev ? '127.0.0.1' : '';
    }
    const identity = proxyIdentity(
      event.request.headers,
      address,
      appConfig.proxyHeader,
      appConfig.proxyTrustedCidrs
    );
    if (identity) {
      event.locals.authenticated = true;
      event.locals.identity = identity;
    }
  }

  if (appConfig && !event.locals.authenticated && !isPublicPath(event.url.pathname)) {
    if (event.url.pathname.startsWith('/api/')) {
      return Response.json({ error: event.locals.i18n.t('error.authentication') }, { status: 401 });
    }
    throw redirect(
      303,
      `/login?returnTo=${encodeURIComponent(event.url.pathname + event.url.search)}`
    );
  }

  if (appConfig && event.locals.authenticated && event.url.pathname === '/login')
    throw redirect(303, '/');

  const response = await resolve(event, {
    transformPageChunk: ({ html }) =>
      html.replace('%mapme.lang%', htmlLang(locale)).replace('%mapme.dir%', locales[locale].dir)
  });
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(self), payment=(), usb=()'
  );
  if (!privateConfig.tileProxyEnabled) {
    const contentSecurityPolicy = response.headers.get('Content-Security-Policy');
    if (contentSecurityPolicy) {
      response.headers.set(
        'Content-Security-Policy',
        contentSecurityPolicy.replace(/img-src ([^;]+)/, (_directive, sources: string) => {
          const values = new Set(sources.split(/\s+/).filter(Boolean));
          values.add(tileOrigin);
          return `img-src ${[...values].join(' ')}`;
        })
      );
    }
  }
  return response;
};
