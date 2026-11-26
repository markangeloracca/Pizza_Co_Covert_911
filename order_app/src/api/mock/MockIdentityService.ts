import type { IdentityService, IdentitySession, IdentityStatus } from '@/api/types';

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Simulates the Stripe Identity lifecycle without a backend or the native SDK.
 * Mirrors the real state machine: requires_input → processing → verified.
 */
export class MockIdentityService implements IdentityService {
  private statuses = new Map<string, IdentityStatus>();

  async createSession(): Promise<IdentitySession> {
    await delay(500);
    const sessionId = `vs_${Math.random().toString(36).slice(2, 10)}`;
    this.statuses.set(sessionId, 'requires_input');
    return {
      sessionId,
      clientSecret: `${sessionId}_secret_mock`,
      status: 'requires_input',
    };
  }

  async runVerification(sessionId: string): Promise<IdentityStatus> {
    // Stand-in for the native document + selfie capture sheet.
    await delay(1400);
    this.statuses.set(sessionId, 'processing');
    await delay(1200);
    this.statuses.set(sessionId, 'verified');
    return 'verified';
  }

  async getStatus(sessionId: string): Promise<IdentityStatus> {
    await delay(300);
    return this.statuses.get(sessionId) ?? 'unstarted';
  }
}
