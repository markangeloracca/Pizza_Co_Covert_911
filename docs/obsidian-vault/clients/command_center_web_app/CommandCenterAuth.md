---
tags: [client]
type: auth
ecosystem: "[[Command Center Web App]]"
service: "[[Command Center Web App]]"
source: "command_center_web_app/src/services/auth.ts"
routes:
  - "POST /realms/pizza-co/protocol/openid-connect/token"
injects:
  - "[[Keycloak IAM]]"
generated: true
---

**Responsibility:**
Keycloak password-grant login and stored operator session for dispatchers.

**Network & Events:**
- **Routes:** POST /realms/pizza-co/protocol/openid-connect/token -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client command-center-web (ROLE_DISPATCHER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[Keycloak IAM]]
- Source: `command_center_web_app/src/services/auth.ts`
