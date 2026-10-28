/**
 * Order domain types.
 *
 * These mirror the backend `OrderDtos` (order_service) so the OrderService can
 * build the request body with no further reshaping:
 *   CreateOrderRequest { orderType, location, items[], addOns[], instructions }
 *   OrderItemRequest   { productId, size, crust, quantity, addOns[], extras[] }
 *   LocationRequest     { latitude, longitude, accuracy, address, unit, accessCode }
 *
 * Covertness (CLAUDE.md): everything here is ordinary pizza-ordering data. The
 * emergency meaning of the codes is decoded only in command_center_service.
 */

import type { MenuItemId, OptionCode } from './menu';

/** A single configured line in the cart. */
export interface CartLine {
  /** Stable line id (a cart can hold the same pizza configured two ways). */
  lineId: string;
  /** Backend `productId`. */
  menuItemId: MenuItemId;
  name: string;
  imageUrl: string;
  /** Selected size/crust codes + their display names (for the summary line). */
  size: OptionCode;
  sizeName: string;
  crust: OptionCode;
  crustName: string;
  /** base + size + crust + item add-ons + item extras, per unit, in cents. */
  unitPriceCents: number;
  quantity: number;
  /** Per-item add-on / extra codes (OrderItemRequest buckets). */
  addOns: OptionCode[];
  extras: OptionCode[];
  /** Display names kept alongside the codes for the cart summary. */
  addOnNames: string[];
  extraNames: string[];
}

/** Delivery context sent with the order (LocationRequest). */
export interface OrderLocation {
  latitude: number;
  longitude: number;
  /** Fix accuracy in meters. */
  accuracy: number;
  address: string;
  unit?: string;
  accessCode?: string;
}

/** The item shape inside `CreateOrderRequest.items[]`. */
export interface OrderItemPayload {
  productId: MenuItemId;
  size: OptionCode;
  crust: OptionCode;
  quantity: number;
  addOns: OptionCode[];
  extras: OptionCode[];
}

/** 'DELIVERY' | 'PICKUP' — plain fulfilment type. */
export type OrderType = 'DELIVERY' | 'PICKUP';

/** What the app hands to the OrderService (mirrors CreateOrderRequest). */
export interface OrderDraft {
  orderType: OrderType;
  location: OrderLocation;
  items: OrderItemPayload[];
  /** Order-level add-on codes (CreateOrderRequest.addOns). */
  addOns: OptionCode[];
  instructions: string;
}

/** Result of a successful placement (OrderReceiptResponse). */
export interface PlacedOrder {
  orderId: string;
  /** Raw backend status code, e.g. ORDER_CONFIRMED. */
  status: string;
  estimatedDeliveryMinutes: number;
  receiptSummary: string;
  placedAt: string; // ISO-8601 (createdAt)
}

/** Status/history row (OrderStatusResponse). Neutral, pizza-only wording. */
export interface OrderSummary {
  orderId: string;
  status: string;
  /** User-facing neutral message from the backend. */
  displayMessage: string;
  driverEtaMinutes: number;
  updatedAt: string; // ISO-8601
}

/** Fields a customer may change on an active order (ModifyOrderRequest). */
export interface OrderModification {
  /** Additional order-level add-on codes to append. */
  addOns: OptionCode[];
  instructions: string;
}

/** Cancellation outcome (CancelOrderResponse). */
export interface CancelledOrder {
  orderId: string;
  status: string;
  message: string;
}
