---
tags: [database]
type: database
ecosystem: "[[Databases]]"
source: "responder_service/src/main/resources/db/migration/"
uses:
  - "[[PostgreSQL]]"
owner: "[[Responder Service]]"
tables:
  - "responder_dispatches"
  - "dispatch_status_history"
generated: true
---

**Responsibility:**
Database owned by [[Responder Service]]. Tables: `responder_dispatches`, `dispatch_status_history`.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: [[PostgreSQL]]
- Injects: None
- Source: `responder_service/src/main/resources/db/migration/`
