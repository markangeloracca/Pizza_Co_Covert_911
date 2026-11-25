---
tags: [client]
type: api-client
ecosystem: "[[Responder Web App]]"
service: "[[Responder Web App]]"
source: "responder_web_app/src/services/dispatchStream.ts"
routes:
  - "GET /api/v1/responders/stream"
listens:
  - "[[sse-dispatch-assigned]]"
  - "[[sse-dispatch-updated]]"
  - "[[sse-dispatch-revoked]]"
injects:
  - "[[ResponderAuth]]"
  - "[[ResponderController]]"
generated: true
---

**Responsibility:**
Opens the authorized SSE stream and parses snapshot and dispatch events.

**Network & Events:**
- **Routes:** GET /api/v1/responders/stream -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client responder-app (ROLE_RESPONDER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Listens for [[sse-dispatch-assigned]], [[sse-dispatch-updated]], [[sse-dispatch-revoked]]

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderAuth]], [[ResponderController]]
- Source: `responder_web_app/src/services/dispatchStream.ts`
