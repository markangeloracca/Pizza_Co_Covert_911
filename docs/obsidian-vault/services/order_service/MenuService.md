---
tags: [service]
type: service
ecosystem: "[[Order Service]]"
service: "[[Order Service]]"
source: "order_service/src/main/java/com/pizzaco/orderservice/service/MenuService.java"
implements:
  - "[[MenuCatalogOperations]]"
generated: true
---

**Responsibility:**
Builds the public Pizza Co. catalog of pizzas, sizes, crusts, dips, drinks and extras using plain item codes only.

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
- Implements: [[MenuCatalogOperations]]
- Source: `order_service/src/main/java/com/pizzaco/orderservice/service/MenuService.java`
