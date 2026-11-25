---
tags: [service]
type: kafka-producer
ecosystem: "[[Order Incident Adapter Service]]"
service: "[[Order Incident Adapter Service]]"
source: "order_incident_adapter_service/src/main/java/com/pizzaco/adapter/messaging/KafkaDecodedIncidentPublisher.java"
produces:
  - "[[topic-incidents-decoded]]"
implements:
  - "[[DecodedIncidentPublisher]]"
generated: true
---

**Responsibility:**
Kafka producer that sends decoded incidents to incidents.decoded.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: [[topic-incidents-decoded]]
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Implements: [[DecodedIncidentPublisher]]
- Source: `order_incident_adapter_service/src/main/java/com/pizzaco/adapter/messaging/KafkaDecodedIncidentPublisher.java`
