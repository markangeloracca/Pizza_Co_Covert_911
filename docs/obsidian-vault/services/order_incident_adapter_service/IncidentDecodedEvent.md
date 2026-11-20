---
tags: [service]
type: model
ecosystem: "[[Order Incident Adapter Service]]"
service: "[[Order Incident Adapter Service]]"
source: "order_incident_adapter_service/src/main/java/com/pizzaco/adapter/model/IncidentDecodedEvent.java"
generated: true
---

**Responsibility:**
Record of the [[topic-incidents-decoded]] payload: category, priority, suspect status, flags, indicators, caller and emergency contact, coordinates.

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
- Source: `order_incident_adapter_service/src/main/java/com/pizzaco/adapter/model/IncidentDecodedEvent.java`
