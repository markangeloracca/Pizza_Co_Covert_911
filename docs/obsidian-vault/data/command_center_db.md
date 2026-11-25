---
tags: [database]
type: database
ecosystem: "[[Databases]]"
source: "command_center_service/src/main/resources/db/migration/"
uses:
  - "[[PostgreSQL]]"
owner: "[[Command Center Service]]"
tables:
  - "incidents"
  - "responders"
  - "dispatch_assignments"
generated: true
---

**Responsibility:**
Database owned by [[Command Center Service]]. Tables: `incidents`, `responders`, `dispatch_assignments`. Added later: incidents.location_history (V2__add_incident_location_history.sql).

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
- Source: `command_center_service/src/main/resources/db/migration/`
