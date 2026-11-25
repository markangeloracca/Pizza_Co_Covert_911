/**
 * Composition root for services — the ONE place implementations are chosen.
 *
 * Menu, orders, and auth are live against the teammate's backend: menu +
 * orders through the API gateway (`/api/v1`), auth through Keycloak. Screens
 * and stores depend only on the interfaces in `./types`, so swapping an
 * implementation is a single-line change here (DIP).
 *
 * Identity verification is live against identity_service through the same
 * gateway; `MockIdentityService` is kept for tests and for running the app
 * with no backend.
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
import { HttpIdentityService } from './http/HttpIdentityService';
import { HttpLiveLocationService } from './http/HttpLiveLocationService';
import { HttpMenuService } from './http/HttpMenuService';
import { HttpOrderService } from './http/HttpOrderService';

export const menuService: MenuService = new HttpMenuService();
export const orderService: OrderService = new HttpOrderService();
export const authService: AuthService = new HttpAuthService();
export const codebookService: CodebookService = new HttpCodebookService();
export const liveLocationService: LiveLocationService =
  new HttpLiveLocationService();

export const identityService: IdentityService = new HttpIdentityService();

export type {
  MenuService,
  OrderService,
  IdentityService,
  AuthService,
  CodebookService,
  LiveLocationService,
  LiveLocationPing,
} from './types';
