---
tags: [service]
type: exception
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/messaging/EventRelayException.java"
generated: true
---

**Responsibility:**
Kafka did not acknowledge an event, so the action must not be treated as done.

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
- Source: `responder_service/src/main/java/com/pizzaco/responder/messaging/EventRelayException.java`
