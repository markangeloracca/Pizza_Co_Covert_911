---
tags: [client]
type: api-client
ecosystem: "[[Order App]]"
service: "[[Order App]]"
source: "order_app/src/api/http/HttpMenuService.ts"
routes:
  - "GET /api/v1/menu"
injects:
  - "[[httpClient]]"
  - "[[MenuController]]"
generated: true
---

**Responsibility:**
Loads the menu catalog.

**Network & Events:**
- **Routes:** GET /api/v1/menu -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client pizza-order-app (ROLE_CUSTOMER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[httpClient]], [[MenuController]]
- Source: `order_app/src/api/http/HttpMenuService.ts`
