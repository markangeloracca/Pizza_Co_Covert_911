/**
 * Neutral presentation of backend order status codes.
 *
 * The codes come straight from the backend `CustomerOrderStatus` enum
 * (order_service): ORDER_CONFIRMED, PREPARING_IN_KITCHEN, IN_THE_OVEN,
 * OUT_FOR_DELIVERY, DELIVERED, ORDER_CANCELLED. We map each onto a 4-step
 * neutral progress track; the backend's own `displayMessage` carries the
 * finer-grained wording, so the two baking stages share one "Preparing" step.
 *
 * Covertness (CLAUDE.md): every label here is ordinary pizza-ordering wording.
 * These codes carry no emergency meaning on the app side, and the app never
 * branches on a cancel PIN — only on the lifecycle stage for UI.
 */

/** Ordered neutral lifecycle, used to place a status on the progress track. */
export const ORDER_STEPS = [
  'Order placed',
  'Preparing',
  'Out for delivery',
  'Delivered',
] as const;

/**
 * Backend status code → progress-track index. Keys are the exact
 * `CustomerOrderStatus` enum names; a few legacy aliases are kept as a
 * defensive fallback in case the backend ever emits a shorter form.
 */
const STEP_BY_CODE: Record<string, number> = {
  // Canonical CustomerOrderStatus values
  ORDER_CONFIRMED: 0,
  PREPARING_IN_KITCHEN: 1,
  IN_THE_OVEN: 1,
  OUT_FOR_DELIVERY: 2,
  DELIVERED: 3,
  // Defensive aliases (not currently emitted by the backend)
  ORDER_RECEIVED: 0,
  CONFIRMED: 0,
  PREPARING: 1,
  IN_KITCHEN: 1,
  ON_THE_WAY: 2,
  COMPLETED: 3,
};

/** Humanize any status code into Title Case ("OUT_FOR_DELIVERY" → "Out For Delivery"). */
function humanize(code: string): string {
  return code
    .toLowerCase()
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** Neutral display label for a status code. */
export function statusLabel(code: string): string {
  const step = STEP_BY_CODE[code];
  return step !== undefined ? ORDER_STEPS[step] : humanize(code);
}

/** Index on the progress track, or -1 for terminal/cancelled/unknown. */
export function statusStep(code: string): number {
  return STEP_BY_CODE[code] ?? -1;
}

export function isCancelled(code: string): boolean {
  return (
    code === 'ORDER_CANCELLED' || code === 'CANCELLED' || code === 'CANCELED'
  );
}

/** Delivered (or completed) orders can no longer be changed. */
export function isComplete(code: string): boolean {
  return statusStep(code) === 3;
}

/** A customer may modify only an active (not complete, not cancelled) order. */
export function canModify(code: string): boolean {
  return !isComplete(code) && !isCancelled(code);
}

/** Short, locale-aware "when" label for a status timestamp. */
export function formatWhen(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const diffMin = Math.round((Date.now() - t) / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr ago`;
  return new Date(t).toLocaleDateString();
}
