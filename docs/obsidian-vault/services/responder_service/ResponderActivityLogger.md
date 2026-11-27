---
tags: [service]
type: component
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/service/ResponderActivityLogger.java"
injects:
  - "[[ResponderActivityLogRepository]]"
generated: true
---

**Responsibility:**
Records every responder action (sign-in and sign-out, duty changes, dispatch lifecycle) and compiles the full trail into the incident archive when a dispatch is resolved, and into a shift report at sign-out.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderActivityLogRepository]]
- Source: `responder_service/src/main/java/com/pizzaco/responder/service/ResponderActivityLogger.java`
