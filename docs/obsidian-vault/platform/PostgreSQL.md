---
tags: [database]
type: database-server
ecosystem: "[[Pizza Ecosystem]]"
source: "infra/postgres/init-db.sql"
uses:
  - "[[order_db]]"
  - "[[command_center_db]]"
  - "[[responder_db]]"
  - "[[live_location_db]]"
generated: true
---

**Responsibility:**
PostgreSQL 16 (infra/docker-compose.yml, host port 5433) with one database and one login per service, created by infra/postgres/init-db.sql. Each schema is owned by that service's Flyway migrations.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: [[order_db]], [[command_center_db]], [[responder_db]], [[live_location_db]]
- Injects: None
- Source: `infra/postgres/init-db.sql`
