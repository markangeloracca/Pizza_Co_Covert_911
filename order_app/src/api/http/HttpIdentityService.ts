/**
 * Live IdentityService — the two customer paths on identity_service, through
 * the gateway.
 *
 *   POST /identity/session → { id, ephemeralKeySecret }
 *   GET  /identity/status  → { status, message }
 *
 * The customer is not named in either call: the gateway derives `X-User-Id`
 * and `X-User-Email` from the verified token and strips any client copies, so
 * the app neither sends nor holds that identity.
 *
 * Status arrives as the backend's enum name. It is mapped here rather than
 * leaked upward, so screens keep depending on the app's own union; anything
 * unrecognised degrades to `unstarted` instead of throwing.
 *
 * Privacy rule: nothing here is logged. The ephemeral key secret in
 * particular is returned to the caller and never written anywhere.
 */

import { http } from '@/api/http/httpClient';
import type {
  IdentityService,
  IdentitySession,
  IdentityState,
  IdentityStatus,
} from '@/api/types';

interface RawSession {
  id: string;
  ephemeralKeySecret: string;
}

interface RawState {
  status: string;
  message: string;
}

const STATUSES: Readonly<Record<string, IdentityStatus>> = {
  UNSTARTED: 'unstarted',
  REQUIRES_INPUT: 'requires_input',
  PROCESSING: 'processing',
  VERIFIED: 'verified',
  CANCELED: 'canceled',
};

export class HttpIdentityService implements IdentityService {
  async createSession(): Promise<IdentitySession> {
    const raw = await http.post<RawSession>('/identity/session', {});
    return { sessionId: raw.id, ephemeralKeySecret: raw.ephemeralKeySecret };
  }

  async getStatus(): Promise<IdentityState> {
    const raw = await http.get<RawState>('/identity/status');
    return {
      status: STATUSES[raw.status] ?? 'unstarted',
      message: raw.message ?? '',
    };
  }
}
