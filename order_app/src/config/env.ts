/**
 * Runtime configuration.
 *
 * Values come from `EXPO_PUBLIC_*` environment variables (Expo inlines these
 * at build time). Copy `.env.example` to `.env` and adjust for your machine.
 *
 * Boundary rule (CLAUDE.md): the app talks to the backend ONLY over REST,
 * through the API gateway — everything funnels through `API_BASE_URL`. The one
 * exception is authentication, which goes directly to Keycloak's token
 * endpoint to obtain the bearer the gateway then requires.
 */

/** Strip a trailing slash so paths join cleanly. */
const trimSlash = (url: string) => url.replace(/\/+$/, '');

/** API gateway front door. Order/menu routes live under `/api/v1`. */
const DEFAULT_API_BASE_URL = 'http://localhost:8080/api/v1';

/** Keycloak base (separate service, not behind the gateway). */
const DEFAULT_KEYCLOAK_URL = 'http://localhost:8081';

/** Base URL for all REST calls to the backend gateway. */
export const API_BASE_URL = trimSlash(
  process.env.EXPO_PUBLIC_API_BASE_URL ?? DEFAULT_API_BASE_URL
);

/** Keycloak origin for the OIDC token endpoint. */
export const KEYCLOAK_URL = trimSlash(
  process.env.EXPO_PUBLIC_KEYCLOAK_URL ?? DEFAULT_KEYCLOAK_URL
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
