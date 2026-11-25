---
tags: [repository]
type: repository
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/repository/ResponderDispatchRepository.java"
uses:
  - "[[responder_db]]"
generated: true
---

**Responsibility:**
JDBC repository for responder dispatches and their append-only status history.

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
- Source: `responder_service/src/main/java/com/pizzaco/responder/repository/ResponderDispatchRepository.java`
