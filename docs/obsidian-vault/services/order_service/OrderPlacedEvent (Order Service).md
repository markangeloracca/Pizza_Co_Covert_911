---
tags: [service]
type: model
ecosystem: "[[Order Service]]"
service: "[[Order Service]]"
source: "order_service/src/main/java/com/pizzaco/orderservice/model/OrderPlacedEvent.java"
generated: true
---

**Responsibility:**
Producer-side record of the [[topic-orders-placed]] payload: user, emergency contact, location, items, add-ons, notes.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Source: `order_service/src/main/java/com/pizzaco/orderservice/model/OrderPlacedEvent.java`
