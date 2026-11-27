/**
 * Runtime configuration.
 *
 * Values come from `EXPO_PUBLIC_*` environment variables (Expo inlines these
 * at build time). Copy `.env.example` to `.env` and adjust for your machine.
 *
 * Boundary rule: the app talks to the backend ONLY over REST,
 * through the API gateway — everything funnels through `API_BASE_URL`. The one
 * exception is authentication, which goes directly to Keycloak's token
 * endpoint to obtain the bearer the gateway then requires.
 */

import Constants from 'expo-constants';

/** Strip a trailing slash so paths join cleanly. */
const trimSlash = (url: string) => url.replace(/\/+$/, '');

/** `http(s)://localhost` or `127.0.0.1`, up to the port or path. */
const LOOPBACK_URL = /^(https?:\/\/)(localhost|127\.0\.0\.1)(?=[:/]|$)/i;

/**
 * The machine Metro is serving this bundle from, e.g. `10.0.0.60` — or null
 * outside development. Expo Go and dev builds both report it.
 */
function devServerHost(): string | null {
  if (!__DEV__) return null;
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as { expoGoConfig?: { debuggerHost?: string } }).expoGoConfig
      ?.debuggerHost;
  const host = hostUri?.split(':')[0]?.trim();
  return host || null;
}

/**
 * `localhost` means "this device". That is the developer's Mac only on an iOS
 * simulator running on that same Mac; on a physical phone, a remote or hosted
 * simulator, or the Android emulator it is the device itself, and every call
 * fails with "Network request failed". In development, a loopback URL is
 * therefore pointed at the host Metro was reached on, which is by definition
 * reachable from this device. Non-loopback URLs, and release builds, are left
 * exactly as configured.
 */
export function resolveDevHost(url: string, host = devServerHost()): string {
  if (!host || !LOOPBACK_URL.test(url)) return url;
  return url.replace(LOOPBACK_URL, `$1${host}`);
}

/** API gateway front door. Order/menu routes live under `/api/v1`. */
const DEFAULT_API_BASE_URL = 'http://localhost:8080/api/v1';

/** Keycloak base (separate service, not behind the gateway). */
const DEFAULT_KEYCLOAK_URL = 'http://localhost:8081';

/** Base URL for all REST calls to the backend gateway. */
export const API_BASE_URL = resolveDevHost(
  trimSlash(process.env.EXPO_PUBLIC_API_BASE_URL ?? DEFAULT_API_BASE_URL)
);

/**
 * Keycloak origin for the OIDC token endpoint. The realm pins its issuer with
 * KC_HOSTNAME, so a token fetched through the dev host still carries the
 * `localhost` issuer the gateway validates against.
 */
export const KEYCLOAK_URL = resolveDevHost(
  trimSlash(process.env.EXPO_PUBLIC_KEYCLOAK_URL ?? DEFAULT_KEYCLOAK_URL)
);

/** Realm and public client used by the customer-facing app (see bruno env). */
export const KEYCLOAK_REALM = process.env.EXPO_PUBLIC_KEYCLOAK_REALM ?? 'pizza-co';
export const KEYCLOAK_CLIENT_ID =
  process.env.EXPO_PUBLIC_KEYCLOAK_CLIENT_ID ?? 'pizza-order-app';

/** Network timeout for a single request, in milliseconds. */
export const REQUEST_TIMEOUT_MS = 10_000;

/**
 * Refresh the access token when it is within this window of expiring, so a
 * request never leaves with a token about to die mid-flight.
 */
export const TOKEN_REFRESH_SKEW_MS = 60_000;
