/**
 * Walkthrough state — which walkthrough is running and how far along it is.
 *
 * A walkthrough advances only when the customer actually does the thing, so
 * there is no Next button to click past. Steps are driven by `signal`, which
 * screens call when something real happens.
 *
 * "Seen" is written when a walkthrough *stops* — finished or skipped — never
 * when it starts. Writing on start loses the walkthrough for good if the app
 * is killed midway through it.
 *
 * All of it is scoped to `userKey`. Signing in as someone else re-hydrates
 * from storage and drops any running walkthrough, so the new customer gets
 * the tips the last one already dismissed.
 */

import { create } from 'zustand';

import { tourStorage } from './storage';
import { TOURS, type TourEvent, type TourId, type TourStep } from './tourSteps';

interface TourState {
  /** Whose `seen` set is loaded. Null before the first hydrate. */
  userKey: string | null;
  active: TourId | null;
  stepIndex: number;
  /** Walkthroughs already finished or skipped. Empty until `hydrate` resolves. */
  seen: ReadonlySet<TourId>;
  /** False until storage has been read, so nothing starts and re-shows itself. */
  hydrated: boolean;
  /** Load this person's record. A new `userKey` resets everything. */
  hydrate: (userKey: string) => Promise<void>;
  /** Begin a walkthrough, unless it has been seen or another one is running. */
  start: (id: TourId) => void;
  /** Report something the customer did; advances only if a step waits for it. */
  signal: (event: TourEvent) => void;
  /** Move on one step, or finish if that was the last. */
  advance: () => void;
  /** End the running walkthrough and remember it. */
  stop: () => void;
}

export const useTourStore = create<TourState>((set, get) => ({
  userKey: null,
  active: null,
  stepIndex: 0,
  seen: new Set<TourId>(),
  hydrated: false,

  hydrate: async (userKey) => {
    // Claiming the key up front is what makes this idempotent: both screens
    // call it, and the second sees the key already taken and returns.
    if (get().userKey === userKey) return;
    set({ userKey, hydrated: false, active: null, stepIndex: 0, seen: new Set() });
    const seen = await tourStorage.loadSeen(userKey);
    // A faster sign-in may have superseded this read.
    if (get().userKey !== userKey) return;
    set({ seen: new Set(seen), hydrated: true });
  },

  start: (id) => {
    const { hydrated, seen, active } = get();
    if (!hydrated || active || seen.has(id)) return;
    set({ active: id, stepIndex: 0 });
  },

  signal: (event) => {
    const { active, stepIndex } = get();
    if (!active) return;
    if (TOURS[active][stepIndex]?.advanceOn !== event) return;
    get().advance();
  },

  advance: () => {
    const { active, stepIndex } = get();
    if (!active) return;
    if (stepIndex + 1 >= TOURS[active].length) {
      get().stop();
      return;
    }
    set({ stepIndex: stepIndex + 1 });
  },

  stop: () => {
    const { active, seen, userKey } = get();
    if (!active) return;
    const next = new Set(seen).add(active);
    set({ active: null, stepIndex: 0, seen: next });
    // Fire and forget: a failed write only means the hints may appear once more.
    if (userKey) void tourStorage.saveSeen(userKey, [...next]);
  },
}));

/** The step a given walkthrough is showing, or undefined when it is not running. */
export function useTourStep(id: TourId): TourStep | undefined {
  return useTourStore((s) =>
    s.active === id ? TOURS[id][s.stepIndex] : undefined
  );
}

/** Where the customer is, for the progress dots. */
export function useTourProgress(id: TourId): { index: number; total: number } {
  const index = useTourStore((s) => (s.active === id ? s.stepIndex : 0));
  return { index, total: TOURS[id].length };
}
