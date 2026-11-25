---
tags: [client]
type: auth
ecosystem: "[[Responder Web App]]"
service: "[[Responder Web App]]"
source: "responder_web_app/src/services/auth.ts"
routes:
  - "POST /realms/pizza-co/protocol/openid-connect/token"
injects:
  - "[[Keycloak IAM]]"
generated: true
---

**Responsibility:**
Keycloak password and refresh grants for responders.

**Network & Events:**
- **Routes:** POST /realms/pizza-co/protocol/openid-connect/token -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client responder-app (ROLE_RESPONDER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[Keycloak IAM]]
- Source: `responder_web_app/src/services/auth.ts`
