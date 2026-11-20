---
tags: [database]
type: database
ecosystem: "[[Databases]]"
source: "order_service/src/main/resources/db/migration/"
uses:
  - "[[PostgreSQL]]"
owner: "[[Order Service]]"
tables:
  - "orders"
  - "order_locations"
  - "order_items"
  - "order_item_options"
  - "order_addons"
generated: true
---

**Responsibility:**
Database owned by [[Order Service]]. Tables: `orders`, `order_locations`, `order_items`, `order_item_options`, `order_addons`.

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
- Source: `order_service/src/main/resources/db/migration/`
