---
tags: [service]
type: interface
ecosystem: "[[Order Incident Adapter Service]]"
service: "[[Order Incident Adapter Service]]"
source: "order_incident_adapter_service/src/main/java/com/pizzaco/adapter/messaging/DecodedIncidentPublisher.java"
implemented_by:
  - "[[KafkaDecodedIncidentPublisher]]"
generated: true
---

**Responsibility:**
Outbound publisher interface for decoded incidents.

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
- Implemented by: [[KafkaDecodedIncidentPublisher]]
- Source: `order_incident_adapter_service/src/main/java/com/pizzaco/adapter/messaging/DecodedIncidentPublisher.java`
