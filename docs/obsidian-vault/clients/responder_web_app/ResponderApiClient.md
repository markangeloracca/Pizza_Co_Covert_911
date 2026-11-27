---
tags: [client]
type: api-client
ecosystem: "[[Responder Web App]]"
service: "[[Responder Web App]]"
source: "responder_web_app/src/services/api.ts"
routes:
  - "POST /api/v1/responders/session/login"
  - "POST /api/v1/responders/session/logout"
  - "POST /api/v1/responders/presence"
  - "GET /api/v1/responders/dispatches"
  - "POST /api/v1/responders/dispatches/{id}/accept"
  - "POST /api/v1/responders/dispatches/{id}/decline"
  - "PATCH /api/v1/responders/dispatches/{id}/status"
injects:
  - "[[ResponderAuth]]"
  - "[[ResponderController]]"
generated: true
---

**Responsibility:**
REST client for shift sign-in and sign-out logging, presence (with the optional `ready` flag after a mid-call issue), the dispatch inbox, accept, decline and status updates.

**Network & Events:**
- **Routes:** POST /api/v1/responders/session/login; POST /api/v1/responders/session/logout; POST /api/v1/responders/presence; GET /api/v1/responders/dispatches; POST /api/v1/responders/dispatches/{id}/accept; POST /api/v1/responders/dispatches/{id}/decline; PATCH /api/v1/responders/dispatches/{id}/status -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client responder-app (ROLE_RESPONDER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderAuth]], [[ResponderController]]
- Source: `responder_web_app/src/services/api.ts`
