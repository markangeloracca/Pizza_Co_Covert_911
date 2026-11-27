/**
 * Starting a walkthrough, and choosing what it points at.
 *
 * Both are data-driven. A walkthrough that teaches the peek gesture is only
 * worth running if the backend actually sent a note to peek at, so when the
 * codebook is empty — or failed to load, which it does silently — nothing
 * starts and the storefront is untouched.
 */

import { useEffect, useMemo } from 'react';

import { useCodebookStore } from '@/store/codebook';
import { useSessionStore } from '@/store/session';
import { useTourStore } from './TourStore';
import type { TourId } from './tourSteps';

/**
 * Run `id` once per customer, as soon as `ready` is true.
 *
 * `ready` is the screen's own judgement that it has something to point at:
 * data loaded, list painted. Starting before that would anchor a hint to a
 * spinner.
 *
 * Keyed on the signed-in customer, so signing out and back in as someone
 * else shows them the tips rather than the last person's dismissal.
 */
export function useTourRunner(id: TourId, ready: boolean): void {
  const userKey = useSessionStore((s) => s.user?.userId);
  const hydrate = useTourStore((s) => s.hydrate);
  const start = useTourStore((s) => s.start);
  const hydrated = useTourStore((s) => s.hydrated);

  useEffect(() => {
    if (userKey) void hydrate(userKey);
  }, [hydrate, userKey]);

  useEffect(() => {
    if (hydrated && ready) start(id);
  }, [hydrated, ready, start, id]);
}

/**
 * The first of `codes` the backend gave a note for — the row a hint should
 * point at — or undefined when none of them has one.
 */
export function useFirstGuided(codes: readonly string[]): string | undefined {
  const meanings = useCodebookStore((s) => s.meanings);
  return useMemo(
    () => codes.find((code) => Boolean(meanings[code])),
    [codes, meanings]
  );
}
