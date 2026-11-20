---
tags: [repository]
type: repository
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/repository/DispatchAssignmentRepository.java"
uses:
  - "[[command_center_db]]"
generated: true
---

**Responsibility:**
JDBC repository for the dispatch assignment log.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: [[command_center_db]]
- Injects: None
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/repository/DispatchAssignmentRepository.java`
