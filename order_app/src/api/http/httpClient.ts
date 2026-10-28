/**
 * Minimal fetch wrapper for the REST backend (via the API gateway).
 *
 * The single place that knows the base URL, JSON headers, timeouts, the bearer
 * token, and how a failed request becomes an error. Services build on it so
 * none of them repeat this plumbing.
 *
 * Auth: the access token (from `authContext`) is attached to every request.
 * On a 401 we transparently refresh once and retry, so an expired token never
 * surfaces to a screen.
 *
 * Privacy rule (CLAUDE.md): never log full payloads — this logs the method,
 * path, and status only, never the body or headers.
 */

import { API_BASE_URL, REQUEST_TIMEOUT_MS } from '@/config/env';
import {
  getAccessToken,
  getRefreshHandler,
} from '@/api/http/authContext';

/** A neutral, user-safe error. The UI shows ordinary "couldn't do that" copy. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly path: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  /** Caller's abort signal (e.g. screen unmount), merged with the timeout. */
  signal?: AbortSignal;
  /** Extra per-call headers (e.g. Idempotency-Key, X-User-*). */
  headers?: Record<string, string>;
  /** Internal: set once a 401 retry has already been attempted. */
  _retried?: boolean;
}

async function request<T>(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  options: RequestOptions = {}
): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), REQUEST_TIMEOUT_MS);

  // Abort if either the caller's signal or our timeout fires.
  const onCallerAbort = () => timeout.abort();
  options.signal?.addEventListener('abort', onCallerAbort);

  const token = getAccessToken();

  try {
    const res = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: timeout.signal,
    });

    // Expired/invalid token: refresh once, then retry the original request.
    if (res.status === 401 && !options._retried) {
      const refresh = getRefreshHandler();
      if (refresh) {
        const fresh = await refresh();
        if (fresh) {
          clearTimeout(timer);
          options.signal?.removeEventListener('abort', onCallerAbort);
          return request<T>(method, path, body, { ...options, _retried: true });
        }
      }
    }

    if (!res.ok) {
      console.warn(`[http] ${method} ${path} -> ${res.status}`);
      throw new ApiError(`Request failed (${res.status})`, res.status, path);
    }

    // 201/204/empty body tolerated for writes that return little or nothing.
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const aborted = err instanceof Error && err.name === 'AbortError';
    console.warn(`[http] ${method} ${path} ${aborted ? 'timed out' : 'failed'}`);
    throw new ApiError(
      aborted ? 'The request timed out.' : 'Network request failed.',
      0,
      path
    );
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onCallerAbort);
  }
}

export const http = {
  get: <T>(path: string, options?: RequestOptions) =>
    request<T>('GET', path, undefined, options),
  post: <T>(path: string, body: unknown, options?: RequestOptions) =>
    request<T>('POST', path, body, options),
};
