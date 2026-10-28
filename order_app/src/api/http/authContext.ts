/**
 * Ambient auth context for outgoing requests.
 *
 * A tiny leaf module (no React, no imports from stores or services) that holds
 * the current access token and a refresh hook. The session store writes to it
 * on sign-in / refresh / sign-out; `httpClient` reads from it to attach the
 * bearer and to recover from a 401. Keeping it separate avoids an import cycle
 * between the store and the HTTP layer.
 */

let accessToken: string | null = null;

/**
 * Invoked by httpClient when a protected request returns 401. Should refresh
 * the token (updating this context) and resolve to the new token, or null if
 * refresh is impossible (then the request fails and the user is signed out).
 */
let refreshHandler: (() => Promise<string | null>) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setRefreshHandler(
  handler: (() => Promise<string | null>) | null
): void {
  refreshHandler = handler;
}

export function getRefreshHandler(): (() => Promise<string | null>) | null {
  return refreshHandler;
}
