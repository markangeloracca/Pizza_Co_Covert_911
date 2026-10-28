/**
 * Menu state — the live catalog fetched from the backend (GET /menu via the
 * gateway).
 *
 * The six option groups are the single source of truth; every lookup and
 * filtered slice below is DERIVED from them (react-state-minimize), so nothing
 * drifts from what the server returned.
 *
 * Selectors that build a NEW array each call are wrapped in `useShallow` so
 * zustand compares by contents, not reference — otherwise every render looks
 * like a change and React warns about an uncached snapshot.
 */

import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { menuService } from '@/api';
import type { MenuCatalog } from '@/api/types';
import type { MenuItem, MenuOption } from '@/types/menu';

type MenuStatus = 'idle' | 'loading' | 'ready' | 'error';

interface MenuState extends MenuCatalog {
  status: MenuStatus;
  /** Neutral, user-safe message for the error state. */
  error: string | null;
  /** Fetch (or refetch) the catalog. Safe to call repeatedly. */
  load: (signal?: AbortSignal) => Promise<void>;
}

const EMPTY_CATALOG: MenuCatalog = {
  items: [],
  sizes: [],
  crusts: [],
  orderAddOns: [],
  itemAddOns: [],
  itemExtras: [],
};

export const useMenuStore = create<MenuState>((set, get) => ({
  ...EMPTY_CATALOG,
  status: 'idle',
  error: null,
  load: async (signal) => {
    // Avoid stacking concurrent loads (e.g. mount + pull-to-refresh).
    if (get().status === 'loading') return;
    set({ status: 'loading', error: null });
    try {
      const catalog = await menuService.getMenu(signal);
      set({ ...catalog, status: 'ready', error: null });
    } catch {
      // Ordinary "couldn't load" copy — no backend/internal detail surfaced.
      set({ status: 'error', error: "We couldn't load the menu. Pull to retry." });
    }
  },
}));

// --- Derived selectors (straight store references unless a new array is built) ---

export const useMenuItems = (): MenuItem[] => useMenuStore((s) => s.items);
export const useMenuSizes = (): MenuOption[] => useMenuStore((s) => s.sizes);
export const useMenuCrusts = (): MenuOption[] => useMenuStore((s) => s.crusts);
export const useMenuOrderAddOns = (): MenuOption[] =>
  useMenuStore((s) => s.orderAddOns);
export const useMenuItemAddOns = (): MenuOption[] =>
  useMenuStore((s) => s.itemAddOns);
export const useMenuItemExtras = (): MenuOption[] =>
  useMenuStore((s) => s.itemExtras);

/** Look up one pizza by id (productId) — used by the customize screen. */
export const useMenuItem = (id: string | undefined): MenuItem | undefined =>
  useMenuStore((s) => (id ? s.items.find((m) => m.id === id) : undefined));

/**
 * Every option the app knows about, indexed for name lookups (cart summary,
 * modify screen). Wrapped in `useShallow` because it builds a new array.
 */
export const useAllOptions = (): MenuOption[] =>
  useMenuStore(
    useShallow((s) => [
      ...s.sizes,
      ...s.crusts,
      ...s.orderAddOns,
      ...s.itemAddOns,
      ...s.itemExtras,
    ])
  );

/**
 * Pure helper: resolve option codes to their full objects, in the order given.
 * Unknown codes are dropped. Lives outside React so callers can memoize it.
 */
export function resolveOptions(
  options: MenuOption[],
  codes: string[]
): MenuOption[] {
  return codes
    .map((code) => options.find((o) => o.code === code))
    .filter((o): o is MenuOption => Boolean(o));
}
