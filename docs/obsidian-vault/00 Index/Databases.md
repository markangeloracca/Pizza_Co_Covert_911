---
tags: [database]
type: index
ecosystem: "[[Pizza Ecosystem]]"
uses:
  - "[[PostgreSQL]]"
  - "[[order_db]]"
  - "[[command_center_db]]"
  - "[[responder_db]]"
  - "[[live_location_db]]"
generated: true
---

**Responsibility:**
Index of the per-service PostgreSQL databases and their tables.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: [[PostgreSQL]], [[order_db]], [[command_center_db]], [[responder_db]], [[live_location_db]]
- Injects: None

```dataview
TABLE owner, tables
FROM "data"
```
