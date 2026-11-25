---
tags: [service]
type: service
ecosystem: "[[Order Service]]"
service: "[[Order Service]]"
source: "order_service/src/main/java/com/pizzaco/orderservice/service/OrderService.java"
injects:
  - "[[OrderEventPublisher]]"
  - "[[OrderRepository]]"
implements:
  - "[[CustomerOrderOperations]]"
  - "[[CovertOrderStatusUpdater]]"
generated: true
---

**Responsibility:**
Core order logic: validates and saves orders, enforces idempotency keys, enriches them with the customer's profile, builds the [[topic-orders-placed]] event, and applies covert status updates ([[CustomerOrderStatus]]).

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[OrderEventPublisher]], [[OrderRepository]]
- Implements: [[CustomerOrderOperations]], [[CovertOrderStatusUpdater]]
- Source: `order_service/src/main/java/com/pizzaco/orderservice/service/OrderService.java`
