---
tags: [service]
type: interface
ecosystem: "[[Order Incident Adapter Service]]"
service: "[[Order Incident Adapter Service]]"
source: "order_incident_adapter_service/src/main/java/com/pizzaco/adapter/service/SafePinVerifier.java"
implemented_by:
  - "[[InMemorySafePinVerifier]]"
generated: true
---

**Responsibility:**
Interface that decides whether a cancel PIN is the caller's genuine safe PIN or a duress or wrong code.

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
- Implemented by: [[InMemorySafePinVerifier]]
- Source: `order_incident_adapter_service/src/main/java/com/pizzaco/adapter/service/SafePinVerifier.java`
