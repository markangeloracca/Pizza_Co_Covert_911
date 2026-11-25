---
tags: [controller]
type: exception-handler
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/config/ResponderExceptionHandler.java"
generated: true
---

**Responsibility:**
Maps responder errors (invalid transition 409, relay failure, closed stream) to neutral pizza-store messages.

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
- Source: `responder_service/src/main/java/com/pizzaco/responder/config/ResponderExceptionHandler.java`
