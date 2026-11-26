/**
 * Composition root for services — the ONE place implementations are chosen.
 *
 * Menu, orders, and auth are live against the teammate's backend: menu +
 * orders through the API gateway (`/api/v1`), auth through Keycloak. Screens
 * and stores depend only on the interfaces in `./types`, so swapping an
 * implementation is a single-line change here (DIP).
 *
 * Identity verification (Stripe Identity) is a sign-up add-on with no backend
 * route yet, so it stays a local stand-in until that is wired.
 */

import type {
  AuthService,
  CodebookService,
  IdentityService,
  LiveLocationService,
  MenuService,
  OrderService,
} from './types';
import { HttpAuthService } from './http/HttpAuthService';
import { HttpCodebookService } from './http/HttpCodebookService';
import { HttpLiveLocationService } from './http/HttpLiveLocationService';
import { HttpMenuService } from './http/HttpMenuService';
import { HttpOrderService } from './http/HttpOrderService';
import { MockIdentityService } from './mock/MockIdentityService';

export const menuService: MenuService = new HttpMenuService();
export const orderService: OrderService = new HttpOrderService();
export const authService: AuthService = new HttpAuthService();
export const codebookService: CodebookService = new HttpCodebookService();
export const liveLocationService: LiveLocationService =
  new HttpLiveLocationService();

// Stripe Identity — future sign-up add-on, not yet backed by a backend route.
export const identityService: IdentityService = new MockIdentityService();

export type {
  MenuService,
  OrderService,
  IdentityService,
  AuthService,
  CodebookService,
  LiveLocationService,
  LiveLocationPing,
} from './types';
