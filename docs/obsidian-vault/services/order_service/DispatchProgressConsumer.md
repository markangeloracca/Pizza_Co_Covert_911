---
tags: [service]
type: kafka-consumer
ecosystem: "[[Order Service]]"
service: "[[Order Service]]"
source: "order_service/src/main/java/com/pizzaco/orderservice/messaging/DispatchProgressConsumer.java"
consumes:
  - "[[topic-dispatches-assigned]]"
  - "[[topic-dispatches-status-changed]]"
injects:
  - "[[CovertOrderTracker]]"
generated: true
---

**Responsibility:**
Kafka listener that deduplicates dispatch events by eventId and forwards them to [[CovertOrderTracker]].

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: [[topic-dispatches-assigned]], [[topic-dispatches-status-changed]]
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[CovertOrderTracker]]
- Source: `order_service/src/main/java/com/pizzaco/orderservice/messaging/DispatchProgressConsumer.java`
