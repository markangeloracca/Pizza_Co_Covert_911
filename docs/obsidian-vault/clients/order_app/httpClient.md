---
tags: [client]
type: http-client
ecosystem: "[[Order App]]"
service: "[[Order App]]"
source: "order_app/src/api/http/httpClient.ts"
routes:
  - "All order_app API calls"
injects:
  - "[[OrderAppConfig]]"
generated: true
---

**Responsibility:**
Shared fetch wrapper: base URL, access token from the auth context, one silent refresh-and-retry on 401, neutral errors.

**Network & Events:**
- **Routes:** All order_app API calls -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client pizza-order-app (ROLE_CUSTOMER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[OrderAppConfig]]
- Source: `order_app/src/api/http/httpClient.ts`
