---
tags: [service]
type: interface
ecosystem: "[[Order Service]]"
service: "[[Order Service]]"
source: "order_service/src/main/java/com/pizzaco/orderservice/messaging/OrderEventPublisher.java"
implemented_by:
  - "[[OrderKafkaProducer]]"
generated: true
---

**Responsibility:**
Outbound publisher interface for order lifecycle events.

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
- Implemented by: [[OrderKafkaProducer]]
- Source: `order_service/src/main/java/com/pizzaco/orderservice/messaging/OrderEventPublisher.java`
