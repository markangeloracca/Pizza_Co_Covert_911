---
tags: [service]
type: service
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/service/ResponderArchiveService.java"
injects:
  - "[[ResponderActivityLogRepository]]"
implements:
  - "[[ResponderArchiveOperations]]"
generated: true
---

**Responsibility:**
Reads the investigation archive after checking the shared investigation password.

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
- Implements: [[ResponderArchiveOperations]]
- Source: `responder_service/src/main/java/com/pizzaco/responder/service/ResponderArchiveService.java`
