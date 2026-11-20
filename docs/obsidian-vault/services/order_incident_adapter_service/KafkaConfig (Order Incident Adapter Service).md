---
tags: [service]
type: kafka-producer
ecosystem: "[[Order Incident Adapter Service]]"
service: "[[Order Incident Adapter Service]]"
source: "order_incident_adapter_service/src/main/java/com/pizzaco/adapter/config/KafkaConfig.java"
produces:
  - "[[topic-orders-placed-dlq]]"
generated: true
---

**Responsibility:**
DefaultErrorHandler with a DeadLetterPublishingRecoverer that parks failed order records on orders.placed.dlq.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: [[topic-orders-placed-dlq]]
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Source: `order_incident_adapter_service/src/main/java/com/pizzaco/adapter/config/KafkaConfig.java`
