---
tags: [service]
type: component
ecosystem: "[[Order Incident Adapter Service]]"
service: "[[Order Incident Adapter Service]]"
source: "order_incident_adapter_service/src/main/java/com/pizzaco/adapter/service/InMemorySafePinVerifier.java"
implements:
  - "[[SafePinVerifier]]"
generated: true
---

**Responsibility:**
In-memory safe PIN store per user. 9999 is the universal duress code and escalates to PRIORITY_1.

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
- Implements: [[SafePinVerifier]]
- Source: `order_incident_adapter_service/src/main/java/com/pizzaco/adapter/service/InMemorySafePinVerifier.java`
