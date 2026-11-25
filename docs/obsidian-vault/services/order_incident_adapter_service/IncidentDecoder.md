---
tags: [service]
type: interface
ecosystem: "[[Order Incident Adapter Service]]"
service: "[[Order Incident Adapter Service]]"
source: "order_incident_adapter_service/src/main/java/com/pizzaco/adapter/service/IncidentDecoder.java"
implemented_by:
  - "[[CovertIncidentDecoderService]]"
generated: true
---

**Responsibility:**
Interface for decoding an order event into an incident and reading the codebook.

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
- Implemented by: [[CovertIncidentDecoderService]]
- Source: `order_incident_adapter_service/src/main/java/com/pizzaco/adapter/service/IncidentDecoder.java`
