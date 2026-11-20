---
tags: [controller]
type: rest-controller
ecosystem: "[[Order Service]]"
service: "[[Order Service]]"
source: "order_service/src/main/java/com/pizzaco/orderservice/controller/OrderController.java"
routes:
  - "POST /api/v1/order"
  - "GET /api/v1/order-status"
  - "GET /api/v1/orders"
  - "POST /api/v1/order/{orderId}/modify"
  - "POST /api/v1/order/{orderId}/cancel"
injects:
  - "[[CustomerOrderOperations]]"
generated: true
---

**Responsibility:**
REST controller for placing, tracking, modifying and cancelling pizza orders. Reads the caller's identity from gateway-injected X-User-* headers and honours the Idempotency-Key header.

**Network & Events:**
- **Routes:** POST /api/v1/order; GET /api/v1/order-status; GET /api/v1/orders; POST /api/v1/order/{orderId}/modify; POST /api/v1/order/{orderId}/cancel -> Routed via [[Spring API Gateway]]
- **Security:** Open at the gateway: no role rule yet (see Known gaps in CLAUDE.md) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[CustomerOrderOperations]]
- Source: `order_service/src/main/java/com/pizzaco/orderservice/controller/OrderController.java`
