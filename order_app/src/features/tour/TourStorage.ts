/**
 * Walkthrough persistence port. The store depends on this, never on a device
 * API, so the choice of keystore stays swappable (DIP).
 *
 * Deliberately not folded into `SessionStorage`: that port is typed to a
 * session and signing out clears it, while "has this person seen the
 * walkthrough" must outlive a sign-out.
 *
 * Everything is scoped to a `userKey`, because the walkthrough belongs to a
 * person, not to a handset — the next person to sign in has not seen it.
 */

import type { TourId } from './tourSteps';

export interface TourStorage {
  /** Empty when nothing is stored for this person, or unreadable — never throws. */
  loadSeen(userKey: string): Promise<readonly TourId[]>;
  saveSeen(userKey: string, seen: readonly TourId[]): Promise<void>;
}
