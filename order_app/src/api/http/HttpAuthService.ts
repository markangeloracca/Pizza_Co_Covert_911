/**
 * Keycloak AuthService — OpenID Connect password grant (ROPC).
 *
 * Talks directly to Keycloak's token endpoint (not the gateway) to obtain the
 * bearer the gateway then requires:
 *   POST {keycloakUrl}/realms/{realm}/protocol/openid-connect/token
 *   grant_type=password | refresh_token, client_id=pizza-order-app, ...
 *
 * Identity claims (username, name, email) are read from the access token so no
 * extra round-trip is needed. `userId` is `preferred_username` (e.g.
 * `customer1`) — the id the backend scopes a customer's orders by.
 *
 * Privacy: never logs credentials, tokens, or claims.
 */

import {
  KEYCLOAK_CLIENT_ID,
  KEYCLOAK_REALM,
  KEYCLOAK_URL,
  REQUEST_TIMEOUT_MS,
} from '@/config/env';
import { ApiError } from '@/api/http/httpClient';
import type {
  AuthCredentials,
  AuthService,
  AuthSession,
} from '@/api/types';

const TOKEN_PATH = `/realms/${KEYCLOAK_REALM}/protocol/openid-connect/token`;
const LOGOUT_PATH = `/realms/${KEYCLOAK_REALM}/protocol/openid-connect/logout`;

/**
 * `offline_access` is what lets a customer stay signed in for days: a plain
 * refresh token dies with the SSO session (30 minutes idle), an offline one is
 * governed by the realm's offline timeouts instead.
 */
const SCOPE = 'openid profile email offline_access';

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  refresh_expires_in: number;
  token_type: string;
}

interface TokenClaims {
  preferred_username?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  email?: string;
  sub?: string;
  /** The address on the customer's account (Keycloak default-address-mapper). */
  delivery_default_address?: string;
}

/** Decode a base64url string to UTF-8 without relying on atob/Buffer. */
function decodeBase64Url(input: string): string {
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const chars =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let bytes = '';
  let buffer = 0;
  let bits = 0;
  for (const ch of base64) {
    const value = chars.indexOf(ch);
    if (value === -1) continue; // skip padding '='
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes += String.fromCharCode((buffer >> bits) & 0xff);
    }
  }
  // Interpret the raw bytes as UTF-8.
  try {
    return decodeURIComponent(
      bytes
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join('')
    );
  } catch {
    return bytes;
  }
}

/** Pull identity claims out of a JWT access token (payload segment). */
function decodeClaims(accessToken: string): TokenClaims {
  const segment = accessToken.split('.')[1];
  if (!segment) return {};
  try {
    return JSON.parse(decodeBase64Url(segment)) as TokenClaims;
  } catch {
    return {};
  }
}

function toSession(token: TokenResponse): AuthSession {
  const claims = decodeClaims(token.access_token);
  const name =
    claims.name ??
    [claims.given_name, claims.family_name].filter(Boolean).join(' ') ??
    claims.preferred_username ??
    '';
  return {
    userId: claims.preferred_username ?? claims.sub ?? '',
    name: name || (claims.preferred_username ?? 'Customer'),
    email: claims.email ?? '',
    savedAddress: claims.delivery_default_address?.trim() || null,
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    expiresAt: Date.now() + token.expires_in * 1000,
    // Keycloak reports 0 for an offline token: it outlives the SSO session.
    refreshExpiresAt: token.refresh_expires_in
      ? Date.now() + token.refresh_expires_in * 1000
      : null,
  };
}

async function requestToken(form: Record<string, string>): Promise<AuthSession> {
  const url = `${KEYCLOAK_URL}${TOKEN_PATH}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(form).toString(),
      signal: controller.signal,
    });
    if (!res.ok) {
      console.warn(`[auth] token endpoint -> ${res.status}`);
      // 401 from the token endpoint means bad credentials / expired refresh.
      throw new ApiError(
        res.status === 401
          ? 'Incorrect username or password.'
          : 'Sign-in is unavailable right now.',
        res.status,
        TOKEN_PATH
      );
    }
    const token = (await res.json()) as TokenResponse;
    return toSession(token);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const aborted = err instanceof Error && err.name === 'AbortError';
    console.warn(`[auth] token request ${aborted ? 'timed out' : 'failed'}`);
    throw new ApiError(
      aborted ? 'The request timed out.' : 'Network request failed.',
      0,
      TOKEN_PATH
    );
  } finally {
    clearTimeout(timer);
  }
}

export class HttpAuthService implements AuthService {
  signIn({ username, password }: AuthCredentials): Promise<AuthSession> {
    return requestToken({
      grant_type: 'password',
      client_id: KEYCLOAK_CLIENT_ID,
      username,
      password,
      scope: SCOPE,
    });
  }

  refresh(refreshToken: string): Promise<AuthSession> {
    return requestToken({
      grant_type: 'refresh_token',
      client_id: KEYCLOAK_CLIENT_ID,
      refresh_token: refreshToken,
    });
  }

  async signOut(refreshToken: string): Promise<void> {
    // An offline token outlives the app, so it has to be revoked at the server
    // and not merely forgotten on the device.
    try {
      await fetch(`${KEYCLOAK_URL}${LOGOUT_PATH}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: KEYCLOAK_CLIENT_ID,
          refresh_token: refreshToken,
        }).toString(),
      });
    } catch {
      console.warn('[auth] logout request failed');
    }
  }
}
