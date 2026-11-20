---
tags: [client]
type: api-client
ecosystem: "[[Order App]]"
service: "[[Order App]]"
source: "order_app/src/api/http/HttpLiveLocationService.ts"
routes:
  - "POST /api/v1/locations/ping"
injects:
  - "[[httpClient]]"
  - "[[LiveLocationController]]"
generated: true
---

**Responsibility:**
Sends the device's GPS ping for the active order.

**Network & Events:**
- **Routes:** POST /api/v1/locations/ping -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client pizza-order-app (ROLE_CUSTOMER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[httpClient]], [[LiveLocationController]]
- Source: `order_app/src/api/http/HttpLiveLocationService.ts`
