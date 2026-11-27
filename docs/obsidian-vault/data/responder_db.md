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
  - "responder_activity_log"
  - "responder_incident_archive"
  - "responder_shift_archive"
generated: true
---

**Responsibility:**
Database owned by [[Responder Service]]. Tables: `responder_dispatches`, `dispatch_status_history`, `responder_activity_log`, `responder_incident_archive`, `responder_shift_archive`.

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
