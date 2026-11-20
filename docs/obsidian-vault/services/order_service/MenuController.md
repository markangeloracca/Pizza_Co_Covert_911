---
tags: [controller]
type: rest-controller
ecosystem: "[[Order Service]]"
service: "[[Order Service]]"
source: "order_service/src/main/java/com/pizzaco/orderservice/controller/MenuController.java"
routes:
  - "GET /api/v1/menu"
injects:
  - "[[MenuCatalogOperations]]"
generated: true
---

**Responsibility:**
REST controller returning the plain pizza menu catalog (no covert meanings).

**Network & Events:**
- **Routes:** GET /api/v1/menu -> Routed via [[Spring API Gateway]]
- **Security:** Open at the gateway: no role rule yet (see Known gaps in CLAUDE.md) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[MenuCatalogOperations]]
- Source: `order_service/src/main/java/com/pizzaco/orderservice/controller/MenuController.java`
