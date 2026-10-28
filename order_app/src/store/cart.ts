/**
 * Cart state.
 *
 * `lines` is the single source of truth. Every total (count, subtotal) is
 * DERIVED via selectors — never stored — so values can't drift out of sync
 * (react-state-minimize). Each line captures the chosen size and crust so the
 * cart can price it and the order payload can carry the exact configuration.
 */

import { create } from 'zustand';
import type { CartLine, OrderItemPayload } from '@/types/order';
import type { MenuItem, MenuOption } from '@/types/menu';

export interface BuildLineInput {
  item: MenuItem;
  size: MenuOption;
  crust: MenuOption;
  quantity: number;
  /** Selected per-item add-ons and extras. */
  addOns: MenuOption[];
  extras: MenuOption[];
}

interface CartState {
  lines: CartLine[];
  addLine: (input: BuildLineInput) => void;
  setQuantity: (lineId: string, quantity: number) => void;
  removeLine: (lineId: string) => void;
  clear: () => void;
}

function buildLine({
  item,
  size,
  crust,
  quantity,
  addOns,
  extras,
}: BuildLineInput): CartLine {
  const modTotal =
    size.priceCents +
    crust.priceCents +
    addOns.reduce((sum, o) => sum + o.priceCents, 0) +
    extras.reduce((sum, o) => sum + o.priceCents, 0);

  return {
    lineId: `line_${Math.random().toString(36).slice(2, 10)}`,
    menuItemId: item.id,
    name: item.name,
    imageUrl: item.imageUrl,
    size: size.code,
    sizeName: size.name,
    crust: crust.code,
    crustName: crust.name,
    unitPriceCents: item.basePriceCents + modTotal,
    quantity,
    addOns: addOns.map((o) => o.code),
    extras: extras.map((o) => o.code),
    addOnNames: addOns.map((o) => o.name),
    extraNames: extras.map((o) => o.name),
  };
}

export const useCartStore = create<CartState>((set) => ({
  lines: [],
  addLine: (input) =>
    set((state) => ({ lines: [...state.lines, buildLine(input)] })),
  setQuantity: (lineId, quantity) =>
    set((state) => ({
      lines:
        quantity <= 0
          ? state.lines.filter((l) => l.lineId !== lineId)
          : state.lines.map((l) =>
              l.lineId === lineId ? { ...l, quantity } : l
            ),
    })),
  removeLine: (lineId) =>
    set((state) => ({ lines: state.lines.filter((l) => l.lineId !== lineId) })),
  clear: () => set({ lines: [] }),
}));

// --- Derived selectors (computed, never stored) ---

export const selectItemCount = (s: CartState): number =>
  s.lines.reduce((n, l) => n + l.quantity, 0);

export const selectSubtotalCents = (s: CartState): number =>
  s.lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0);

export const useCartCount = () => useCartStore(selectItemCount);
export const useCartSubtotal = () => useCartStore(selectSubtotalCents);

/** Map the cart to the `CreateOrderRequest.items[]` payload shape. */
export function toOrderItems(lines: CartLine[]): OrderItemPayload[] {
  return lines.map((l) => ({
    productId: l.menuItemId,
    size: l.size,
    crust: l.crust,
    quantity: l.quantity,
    addOns: l.addOns,
    extras: l.extras,
  }));
}
