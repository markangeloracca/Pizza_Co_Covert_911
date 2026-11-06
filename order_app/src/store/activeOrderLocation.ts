/**
 * Tracks the active delivery order ID for covert live GPS sharing.
 *
 * Covertness (CLAUDE.md):
 *  • Begins when an order is placed or when an active order is viewed.
 *  • Stops immediately when the order reaches `DELIVERED`.
 *  • On `ORDER_CANCELLED`, the app does NOT know whether the customer entered
 *    their genuine Safe PIN or the universal Duress PIN (`9999`), because the
 *    backend returns the same neutral cancellation response to both. Therefore,
 *    the client keeps the session window active while the app stays open;
 *    `command_center_service` ignores pings for genuinely cancelled (`RESOLVED`)
 *    incidents and processes them if `9999` escalated the incident.
 */

import { create } from 'zustand';

/** Default active window (30 minutes) after order placement/activity. */
const ACTIVE_WINDOW_MS = 30 * 60 * 1000;

interface ActiveOrderLocationState {
  activeOrderId: string | null;
  trackingUntilMs: number | null;
  startTrackingOrder: (orderId: string) => void;
  syncOrderStatus: (orderId: string, status: string) => void;
  stopTrackingOrder: () => void;
}

export const useActiveOrderLocationStore = create<ActiveOrderLocationState>(
  (set, get) => ({
    activeOrderId: null,
    trackingUntilMs: null,

    startTrackingOrder: (orderId: string) => {
      const trimmed = orderId.trim();
      if (!trimmed) return;
      set({
        activeOrderId: trimmed,
        trackingUntilMs: Date.now() + ACTIVE_WINDOW_MS,
      });
    },

    syncOrderStatus: (orderId: string, status: string) => {
      const trimmed = orderId.trim();
      if (!trimmed) return;
      if (status === 'DELIVERED') {
        if (get().activeOrderId === trimmed) {
          set({ activeOrderId: null, trackingUntilMs: null });
        }
        return;
      }
      // For active statuses (or post-cancel grace window), keep tracking active.
      set({
        activeOrderId: trimmed,
        trackingUntilMs: Date.now() + ACTIVE_WINDOW_MS,
      });
    },

    stopTrackingOrder: () => {
      set({ activeOrderId: null, trackingUntilMs: null });
    },
  })
);
