/**
 * Money formatting. Amounts are stored as integer cents everywhere; only the
 * view layer converts to a display string.
 */

// Hoisted once (see react-native-skills: js-hoist-intl) — creating an
// Intl.NumberFormat per render is expensive.
const CURRENCY = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

export function formatCents(cents: number): string {
  return CURRENCY.format(cents / 100);
}

/** "+$2.00" style label for modifier prices. */
export function formatAddCents(cents: number): string {
  return `+${formatCents(cents)}`;
}
