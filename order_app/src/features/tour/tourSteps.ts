/**
 * The walkthrough's content — the only file that needs editing to change what
 * a first-time customer is told, or in what order.
 *
 * Two separate walkthroughs rather than one: the customize screen is presented
 * as a native modal, which owns its own view hierarchy, so nothing mounted on
 * the menu screen can draw over it. Each screen therefore runs its own.
 *
 * NOTE (covertness): this copy teaches an ordinary app gesture and nothing
 * more. It never says what a note means, only that one exists and how to read
 * it. Read over someone's shoulder it is a food app explaining its own UI.
 */

export type TourId = 'menu' | 'customize';

/** What a customer did. Steps wait for one of these to complete. */
export type TourEvent =
  | 'continue'
  | 'peek-opened'
  | 'item-opened'
  | 'added-to-cart';

export interface TourStep {
  /** Stable key, also used by screens to tell which element to highlight. */
  id: string;
  /** The line the customer reads. One sentence, plain, no jargon. */
  text: string;
  /** The event that completes this step. */
  advanceOn: TourEvent;
  /**
   * `hard` offers no Continue: the gesture is the only way forward, because
   * reading about a swipe teaches nobody how to swipe. Skip is always offered,
   * so a hard gate can never trap anyone.
   */
  gate: 'hard' | 'soft';
}

const MENU_STEPS: readonly TourStep[] = [
  {
    id: 'welcome',
    text: "Welcome to Pizza Co. Scroll to see what's on today.",
    advanceOn: 'continue',
    gate: 'soft',
  },
  {
    id: 'peek-card',
    text: 'Some items carry a short note. Swipe a card to the left to read it.',
    advanceOn: 'peek-opened',
    gate: 'hard',
  },
  {
    id: 'open-item',
    text: 'Tap a pizza to start customizing it.',
    advanceOn: 'item-opened',
    gate: 'soft',
  },
];

const CUSTOMIZE_STEPS: readonly TourStep[] = [
  {
    id: 'peek-option',
    text: 'Extras work the same way — tap to choose, swipe for a note.',
    advanceOn: 'peek-opened',
    gate: 'soft',
  },
  {
    id: 'add-to-cart',
    text: 'When it looks right, add it to your cart.',
    advanceOn: 'added-to-cart',
    gate: 'soft',
  },
];

export const TOURS: Readonly<Record<TourId, readonly TourStep[]>> = {
  menu: MENU_STEPS,
  customize: CUSTOMIZE_STEPS,
};
