---
tags: [repository]
type: repository
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/repository/ResponderActivityLogRepository.java"
uses:
  - "[[responder_db]]"
generated: true
---

**Responsibility:**
JDBC repository for the responder activity log and the incident and shift archives compiled from it.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: [[responder_db]]
- Injects: None
- Source: `responder_service/src/main/java/com/pizzaco/responder/repository/ResponderActivityLogRepository.java`
