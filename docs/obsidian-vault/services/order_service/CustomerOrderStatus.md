---
tags: [service]
type: enum
ecosystem: "[[Order Service]]"
service: "[[Order Service]]"
source: "order_service/src/main/java/com/pizzaco/orderservice/model/CustomerOrderStatus.java"
generated: true
---

**Responsibility:**
Neutral pizza statuses shown to the customer (ORDER_CONFIRMED, PREPARING_IN_KITCHEN, IN_THE_OVEN, OUT_FOR_DELIVERY, DELIVERED, ORDER_CANCELLED) with display text and ETA.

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
- Source: `order_service/src/main/java/com/pizzaco/orderservice/model/CustomerOrderStatus.java`
