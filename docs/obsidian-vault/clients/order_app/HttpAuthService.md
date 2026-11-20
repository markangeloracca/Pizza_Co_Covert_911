---
tags: [client]
type: auth
ecosystem: "[[Order App]]"
service: "[[Order App]]"
source: "order_app/src/api/http/HttpAuthService.ts"
routes:
  - "POST /realms/pizza-co/protocol/openid-connect/token"
injects:
  - "[[Keycloak IAM]]"
generated: true
---

**Responsibility:**
Gets and refreshes tokens from Keycloak's token endpoint (password and refresh_token grants) and reads identity claims from the token. Never logs credentials.

**Network & Events:**
- **Routes:** POST /realms/pizza-co/protocol/openid-connect/token -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client pizza-order-app (ROLE_CUSTOMER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[Keycloak IAM]]
- Source: `order_app/src/api/http/HttpAuthService.ts`
