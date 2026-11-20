---
tags: [controller]
type: exception-handler
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/config/CommandCenterExceptionHandler.java"
generated: true
---

**Responsibility:**
Maps not-found and bad-request errors from the dispatch controllers to HTTP responses.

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
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/config/CommandCenterExceptionHandler.java`
