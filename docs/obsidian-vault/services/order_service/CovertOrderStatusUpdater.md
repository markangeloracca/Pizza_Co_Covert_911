---
tags: [service]
type: interface
ecosystem: "[[Order Service]]"
service: "[[Order Service]]"
source: "order_service/src/main/java/com/pizzaco/orderservice/service/CovertOrderStatusUpdater.java"
implemented_by:
  - "[[OrderService]]"
generated: true
---

**Responsibility:**
Narrow interface that lets dispatch handlers advance the covert order status without touching order creation.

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
- Implemented by: [[OrderService]]
- Source: `order_service/src/main/java/com/pizzaco/orderservice/service/CovertOrderStatusUpdater.java`
