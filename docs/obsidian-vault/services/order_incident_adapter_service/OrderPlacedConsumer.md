---
tags: [service]
type: kafka-consumer
ecosystem: "[[Order Incident Adapter Service]]"
service: "[[Order Incident Adapter Service]]"
source: "order_incident_adapter_service/src/main/java/com/pizzaco/adapter/messaging/OrderPlacedConsumer.java"
consumes:
  - "[[topic-orders-placed]]"
injects:
  - "[[IncidentDecoder]]"
  - "[[DecodedIncidentPublisher]]"
generated: true
---

**Responsibility:**
Kafka listener that deduplicates orders by eventId, decodes them and publishes the result. Failures go to the DLQ after retries.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: [[topic-orders-placed]]
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[IncidentDecoder]], [[DecodedIncidentPublisher]]
- Source: `order_incident_adapter_service/src/main/java/com/pizzaco/adapter/messaging/OrderPlacedConsumer.java`
