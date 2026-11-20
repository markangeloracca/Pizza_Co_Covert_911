---
tags: [client]
type: api-client
ecosystem: "[[Order App]]"
service: "[[Order App]]"
source: "order_app/src/api/http/HttpOrderService.ts"
routes:
  - "POST /api/v1/order"
  - "GET /api/v1/order-status"
  - "GET /api/v1/orders"
  - "POST /api/v1/order/{id}/modify"
  - "POST /api/v1/order/{id}/cancel"
injects:
  - "[[httpClient]]"
  - "[[OrderController]]"
generated: true
---

**Responsibility:**
Places, tracks, lists, modifies and cancels orders.

**Network & Events:**
- **Routes:** POST /api/v1/order; GET /api/v1/order-status; GET /api/v1/orders; POST /api/v1/order/{id}/modify; POST /api/v1/order/{id}/cancel -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client pizza-order-app (ROLE_CUSTOMER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[httpClient]], [[OrderController]]
- Source: `order_app/src/api/http/HttpOrderService.ts`
