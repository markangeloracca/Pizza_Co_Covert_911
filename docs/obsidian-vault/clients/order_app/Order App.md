---
tags: [client]
type: client-app
ecosystem: "[[Pizza Ecosystem]]"
source: "order_app/"
routes:
  - "POST /realms/pizza-co/protocol/openid-connect/token"
  - "GET /api/v1/menu"
  - "POST /api/v1/order"
  - "GET /api/v1/order-status"
  - "GET /api/v1/orders"
  - "POST /api/v1/order/{id}/modify"
  - "POST /api/v1/order/{id}/cancel"
  - "POST /api/v1/locations/ping"
injects:
  - "[[httpClient]]"
  - "[[HttpAuthService]]"
  - "[[HttpMenuService]]"
  - "[[HttpOrderService]]"
  - "[[OrderAppConfig]]"
  - "[[HttpLiveLocationService]]"
  - "[[useLiveOrderLocation]]"
  - "[[CheckoutScreen]]"
generated: true
---

**Responsibility:**
Expo / React Native covert ordering app. Looks like an ordinary pizza app: menu, cart, checkout with location picker, order tracking and history. Holds no covert meanings.

**Network & Events:**
- **Routes:** POST /realms/pizza-co/protocol/openid-connect/token; GET /api/v1/menu; POST /api/v1/order; GET /api/v1/order-status; GET /api/v1/orders; POST /api/v1/order/{id}/modify; POST /api/v1/order/{id}/cancel; POST /api/v1/locations/ping -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client pizza-order-app (ROLE_CUSTOMER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[httpClient]], [[HttpAuthService]], [[HttpMenuService]], [[HttpOrderService]], [[OrderAppConfig]], [[HttpLiveLocationService]], [[useLiveOrderLocation]], [[CheckoutScreen]]
- Source: `order_app/`
