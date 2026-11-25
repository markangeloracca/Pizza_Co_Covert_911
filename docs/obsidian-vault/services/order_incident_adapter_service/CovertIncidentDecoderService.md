---
tags: [service]
type: service
ecosystem: "[[Order Incident Adapter Service]]"
service: "[[Order Incident Adapter Service]]"
source: "order_incident_adapter_service/src/main/java/com/pizzaco/adapter/service/CovertIncidentDecoderService.java"
injects:
  - "[[SafePinVerifier]]"
implements:
  - "[[IncidentDecoder]]"
generated: true
---

**Responsibility:**
Implements the [[Covert Code]]: pizza -> category, size -> priority, crust -> suspect status, add-ons and extras -> tactical flags and indicators. Unknown combinations are flagged for review; cancel requests are checked against the safe PIN.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[SafePinVerifier]]
- Implements: [[IncidentDecoder]]
- Source: `order_incident_adapter_service/src/main/java/com/pizzaco/adapter/service/CovertIncidentDecoderService.java`
