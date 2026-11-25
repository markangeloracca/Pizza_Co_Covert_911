---
tags: [service]
type: kafka-producer
ecosystem: "[[Order Service]]"
service: "[[Order Service]]"
source: "order_service/src/main/java/com/pizzaco/orderservice/messaging/OrderKafkaProducer.java"
produces:
  - "[[topic-orders-placed]]"
implements:
  - "[[OrderEventPublisher]]"
generated: true
---

**Responsibility:**
Kafka producer that sends order events to [[topic-orders-placed]] keyed by userId (acks=all, but it does not wait for the ack).

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: [[topic-orders-placed]]
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Implements: [[OrderEventPublisher]]
- Source: `order_service/src/main/java/com/pizzaco/orderservice/messaging/OrderKafkaProducer.java`
