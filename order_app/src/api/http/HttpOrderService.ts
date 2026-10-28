/**
 * Live OrderService — the full order lifecycle through the gateway.
 *
 *   POST /order                    place        → OrderReceiptResponse
 *   GET  /order-status?orderId=    status       → OrderStatusResponse
 *   GET  /orders                   history      → OrderStatusResponse[]
 *   POST /order/{id}/modify        modify       → OrderStatusResponse
 *   POST /order/{id}/cancel        cancel       → CancelOrderResponse
 *
 * The only headers this adapter adds are a per-placement `Idempotency-Key`
 * (a retried placement must never create a duplicate order — losing or
 * doubling an order is the worst failure mode for a possible emergency,
 * CLAUDE.md reliability rule). Authentication rides on the `Authorization`
 * bearer attached by `httpClient`; the gateway derives and injects the
 * customer identity from the verified JWT, so this adapter sends no `X-User-*`
 * headers of its own (keycloak_api_gateway_implementation_plan.md §6 Step 4).
 *
 * The request body matches the backend DTOs exactly, so no reshaping is needed.
 */

import { http } from '@/api/http/httpClient';
import type { OrderService } from '@/api/types';
import type {
  CancelledOrder,
  OrderDraft,
  OrderModification,
  OrderSummary,
  PlacedOrder,
} from '@/types/order';

interface RawReceipt {
  orderId: string;
  status: string;
  estimatedDeliveryMinutes: number;
  receiptSummary: string;
  createdAt: string;
}
interface RawStatus {
  orderId: string;
  status: string;
  displayMessage: string;
  driverEtaMinutes: number;
  updatedAt: string;
}
interface RawCancel {
  orderId: string;
  status: string;
  message: string;
}

/** Collision-resistant idempotency key. Not security-sensitive. */
function newIdempotencyKey(): string {
  const rand = () => Math.random().toString(16).slice(2, 10);
  return `${Date.now().toString(16)}-${rand()}-${rand()}`;
}

function toSummary(raw: RawStatus): OrderSummary {
  return {
    orderId: raw.orderId,
    status: raw.status,
    displayMessage: raw.displayMessage,
    driverEtaMinutes: raw.driverEtaMinutes,
    updatedAt: raw.updatedAt,
  };
}

export class HttpOrderService implements OrderService {
  async placeOrder(draft: OrderDraft): Promise<PlacedOrder> {
    const body = {
      orderType: draft.orderType,
      location: {
        latitude: draft.location.latitude,
        longitude: draft.location.longitude,
        accuracy: draft.location.accuracy,
        address: draft.location.address,
        unit: draft.location.unit ?? null,
        accessCode: draft.location.accessCode ?? null,
      },
      items: draft.items.map((i) => ({
        productId: i.productId,
        size: i.size,
        crust: i.crust,
        quantity: i.quantity,
        addOns: i.addOns,
        extras: i.extras,
      })),
      addOns: draft.addOns,
      instructions: draft.instructions,
    };

    const raw = await http.post<RawReceipt>('/order', body, {
      headers: { 'Idempotency-Key': newIdempotencyKey() },
    });

    return {
      orderId: raw.orderId,
      status: raw.status,
      estimatedDeliveryMinutes: raw.estimatedDeliveryMinutes,
      receiptSummary: raw.receiptSummary,
      placedAt: raw.createdAt,
    };
  }

  async getOrderStatus(orderId: string): Promise<OrderSummary> {
    const raw = await http.get<RawStatus>(
      `/order-status?orderId=${encodeURIComponent(orderId)}`
    );
    return toSummary(raw);
  }

  async listOrders(): Promise<OrderSummary[]> {
    const raw = await http.get<RawStatus[]>('/orders');
    return (raw ?? []).map(toSummary);
  }

  async modifyOrder(
    orderId: string,
    modification: OrderModification
  ): Promise<OrderSummary> {
    const raw = await http.post<RawStatus>(
      `/order/${encodeURIComponent(orderId)}/modify`,
      { addOns: modification.addOns, instructions: modification.instructions }
    );
    return toSummary(raw);
  }

  async cancelOrder(orderId: string, code: string): Promise<CancelledOrder> {
    // `code` rides in `promoOrLoyaltyCode`. The app does not interpret it: a
    // genuine Safe PIN and the universal Duress PIN are sent identically and
    // the backend returns the same neutral response to both.
    const raw = await http.post<RawCancel>(
      `/order/${encodeURIComponent(orderId)}/cancel`,
      { promoOrLoyaltyCode: code }
    );
    return { orderId: raw.orderId, status: raw.status, message: raw.message };
  }
}
