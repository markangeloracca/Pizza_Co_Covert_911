---
tags: [service]
type: interface
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/service/ResponderDispatchNotifier.java"
implemented_by:
  - "[[ResponderSocketIoBroadcaster]]"
generated: true
---

**Responsibility:**
Interface for pushing dispatch changes to a responder's devices.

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
- Implemented by: [[ResponderSocketIoBroadcaster]]
- Source: `responder_service/src/main/java/com/pizzaco/responder/service/ResponderDispatchNotifier.java`
