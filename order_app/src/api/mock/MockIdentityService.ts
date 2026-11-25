import type {
  IdentityService,
  IdentitySession,
  IdentityState,
  IdentityStatus,
} from '@/api/types';

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Stand-in for tests and for running the app with no backend. Mirrors the real
 * state machine (requires_input → verified) without the provider or the native
 * sheet, and returns the same kind of neutral wording the backend authors.
 */
export class MockIdentityService implements IdentityService {
  private status: IdentityStatus = 'unstarted';

  async createSession(): Promise<IdentitySession> {
    await delay(400);
    this.status = 'requires_input';
    return {
      sessionId: `vs_mock_${Math.random().toString(36).slice(2, 10)}`,
      ephemeralKeySecret: 'mock-not-a-real-ephemeral-key',
    };
  }

  async getStatus(): Promise<IdentityState> {
    await delay(250);
    // A check that has been started settles on the next look, the way a
    // document check usually finishes while the customer is still on screen.
    if (this.status === 'requires_input') this.status = 'verified';
    return { status: this.status, message: MESSAGES[this.status] };
  }
}

const MESSAGES: Readonly<Record<IdentityStatus, string>> = {
  unstarted: 'We just need to confirm a few details on your account.',
  requires_input: "We couldn't confirm your details. Please try again.",
  processing: "We're confirming your details. This usually only takes a moment.",
  verified: 'Your account is all set.',
  canceled: 'That check was cancelled. You can start again whenever you like.',
};
