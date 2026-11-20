---
tags: [controller]
type: exception-handler
ecosystem: "[[Order Service]]"
service: "[[Order Service]]"
source: "order_service/src/main/java/com/pizzaco/orderservice/config/PizzaStoreExceptionHandler.java"
generated: true
---

**Responsibility:**
Maps order errors (not found, idempotency conflict, bad request, missing header) to neutral pizza-store messages, keeping the cover story.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Source: `order_service/src/main/java/com/pizzaco/orderservice/config/PizzaStoreExceptionHandler.java`
