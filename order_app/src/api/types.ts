/**
 * Service interfaces (ports).
 *
 * Screens and stores depend on these abstractions, never on a concrete class.
 * `src/api/index.ts` wires the live Http* / Keycloak implementations; swapping
 * one is a single-line change there, with no screen edits (DIP, see
 * solid_refactoring_documentation.md).
 *
 * Boundary rules: the app talks to order_service ONLY over REST
 * through the gateway, and to Keycloak only for the token. It never touches
 * Kafka and never calls another service directly.
 */

import type {
  CancelledOrder,
  OrderDraft,
  OrderModification,
  OrderSummary,
  PlacedOrder,
} from '@/types/order';
import type { MenuItem, MenuOption } from '@/types/menu';

/** The full catalog from `GET /menu`, split into its option groups. */
export interface MenuCatalog {
  items: MenuItem[];
  sizes: MenuOption[];
  crusts: MenuOption[];
  /** Order-level add-ons (CreateOrderRequest.addOns). */
  orderAddOns: MenuOption[];
  /** Per-item add-ons (OrderItemRequest.addOns). */
  itemAddOns: MenuOption[];
  /** Per-item extras (OrderItemRequest.extras). */
  itemExtras: MenuOption[];
}

export interface MenuService {
  /** GET the live catalog. `signal` cancels on unmount. Public — no auth. */
  getMenu(signal?: AbortSignal): Promise<MenuCatalog>;
}

/**
 * The guide lines shown by swipe-to-peek, keyed by catalog code.
 *
 * Flattened across the server's groups (pizzas, sizes, crusts, add-ons and
 * extras); catalog codes are unique across groups, so one lookup covers them
 * all. The app holds NO mapping of its own — it renders what this returns and
 * nothing else, so the association between a code and its meaning exists only
 * in the backend. A code absent here simply gets no peek affordance.
 */
export interface Codebook {
  /** code → meaning, exactly as the server worded it. */
  meanings: Readonly<Record<string, string>>;
}

export interface CodebookService {
  /** GET the active mappings. `signal` cancels on unmount. */
  getCodebook(signal?: AbortSignal): Promise<Codebook>;
}

/**
 * The order lifecycle port.
 *
 * Identity is NOT passed here. The app sends only its Bearer token; the API
 * gateway validates it and injects the verified `X-User-*` identity headers
 * (id, name, phone, home address, emergency contact) from the JWT claims,
 * stripping any client-supplied copies (keycloak_api_gateway_implementation_plan.md
 * §6 Step 4). The backend scopes every read and enriches every write from that
 * gateway-verified identity, so the app neither holds nor transmits it — which
 * also keeps those details off the wire and out of the device's control.
 */
export interface OrderService {
  /** POST /order — persisted + published by the backend on our behalf. */
  placeOrder(draft: OrderDraft): Promise<PlacedOrder>;
  /** GET /order-status?orderId= — neutral pizza progress. */
  getOrderStatus(orderId: string): Promise<OrderSummary>;
  /** GET /orders — the signed-in customer's history, newest first. */
  listOrders(): Promise<OrderSummary[]>;
  /** POST /order/{id}/modify — append add-ons / update instructions. */
  modifyOrder(
    orderId: string,
    modification: OrderModification
  ): Promise<OrderSummary>;
  /**
   * POST /order/{id}/cancel — `code` rides in `promoOrLoyaltyCode`. The app
   * never interprets it: a genuine Safe PIN and the universal Duress PIN look
   * identical here and return the same neutral result (covertness rule).
   */
  cancelOrder(orderId: string, code: string): Promise<CancelledOrder>;
}

/** Keycloak credentials — username (e.g. `customer1`), not necessarily email. */
export interface AuthCredentials {
  username: string;
  password: string;
}

/** An authenticated session: identity claims + OIDC tokens. */
export interface AuthSession {
  /** Keycloak `preferred_username` — the backend's customer id. */
  userId: string;
  name: string;
  email: string;
  /**
   * The delivery address held on the customer's account, or null if they have
   * none. It rides in the token, so offering it costs no extra call — and the
   * app only ever reads it: changing it is the account's business, not ours.
   */
  savedAddress: string | null;
  accessToken: string;
  refreshToken: string;
  /** Epoch ms when the access token expires. */
  expiresAt: number;
  /** Epoch ms when the refresh token expires, or null when it does not. */
  refreshExpiresAt: number | null;
}

export interface AuthService {
  /** Password grant against Keycloak; returns tokens + identity claims. */
  signIn(credentials: AuthCredentials): Promise<AuthSession>;
  /** Exchange a refresh token for a fresh session. */
  refresh(refreshToken: string): Promise<AuthSession>;
  /** Revoke the session server-side. Best effort; never throws. */
  signOut(refreshToken: string): Promise<void>;
}

/**
 * Identity verification — confirms the signed-in customer is a real person
 * holding valid ID, as a sign-up step.
 *
 * The app holds no verification configuration and sees no verified output. It
 * asks the backend to open a session, hands the two returned values straight
 * to the native sheet, and afterwards asks the backend what the outcome was.
 * Who the customer is never appears in a request: the gateway derives it from
 * the verified token and the backend scopes everything to that.
 */
export type IdentityStatus =
  | 'unstarted'
  | 'requires_input'
  | 'processing'
  | 'verified'
  | 'canceled';

/** What the native sheet needs, and nothing else. */
export interface IdentitySession {
  sessionId: string;
  /**
   * Single-use and expires after an hour. Passed to the sheet and dropped —
   * never persisted, never logged, never put in a URL (provider guidance).
   */
  ephemeralKeySecret: string;
}

/** The current state of the signed-in customer's check. */
export interface IdentityState {
  status: IdentityStatus;
  /** Ordinary customer wording, authored by the backend. */
  message: string;
}

/**
 * Note there is no `runVerification`: the native SDK drives the capture sheet
 * through its own hook, so the sheet is not something this port can present.
 */
export interface IdentityService {
  /** Starts a check, or resumes one already in progress. */
  createSession(): Promise<IdentitySession>;
  /** The signed-in customer's current status. */
  getStatus(): Promise<IdentityState>;
}

/**
 * Delivery coordinate update sent while an order is active.
 * Routed via api-gateway to live_location_service (`POST /api/v1/locations/ping`).
 */
export interface LiveLocationPing {
  orderId: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  heading?: number | null;
  speed?: number | null;
  capturedAt: string;
}

export interface LiveLocationService {
  /** Quietly sends a delivery coordinate update; never throws to UI. */
  sendLocationPing(ping: LiveLocationPing, signal?: AbortSignal): Promise<void>;
}
