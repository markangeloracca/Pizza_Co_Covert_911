---
tags: [repository]
type: repository
ecosystem: "[[Order Service]]"
service: "[[Order Service]]"
source: "order_service/src/main/java/com/pizzaco/orderservice/repository/OrderRepository.java"
uses:
  - "[[order_db]]"
generated: true
---

**Responsibility:**
JDBC repository for orders, items, item options and add-ons. Option codes are encrypted at rest with an AES key.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: [[order_db]]
- Injects: None
- Source: `order_service/src/main/java/com/pizzaco/orderservice/repository/OrderRepository.java`
