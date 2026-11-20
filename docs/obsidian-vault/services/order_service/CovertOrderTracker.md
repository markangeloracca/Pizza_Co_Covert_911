---
tags: [service]
type: service
ecosystem: "[[Order Service]]"
service: "[[Order Service]]"
source: "order_service/src/main/java/com/pizzaco/orderservice/service/CovertOrderTracker.java"
injects:
  - "[[CovertOrderStatusUpdater]]"
generated: true
---

**Responsibility:**
Remembers which responder holds each order and turns dispatch events into neutral customer statuses: assigned -> PREPARING_IN_KITCHEN, ACCEPTED -> IN_THE_OVEN, EN_ROUTE / ON_SCENE -> OUT_FOR_DELIVERY, RESOLVED -> DELIVERED.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[CovertOrderStatusUpdater]]
- Source: `order_service/src/main/java/com/pizzaco/orderservice/service/CovertOrderTracker.java`
