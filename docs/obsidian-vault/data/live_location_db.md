---
tags: [database]
type: database
ecosystem: "[[Databases]]"
source: "live_location_service/src/main/resources/db/migration/"
uses:
  - "[[PostgreSQL]]"
owner: "[[Live Location Service]]"
tables:
  - "caller_latest_locations"
  - "caller_location_history"
generated: true
---

**Responsibility:**
Database owned by [[Live Location Service]]. Tables: `caller_latest_locations`, `caller_location_history`.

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
- Source: `live_location_service/src/main/resources/db/migration/`
