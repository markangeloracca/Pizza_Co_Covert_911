---
tags: [client]
type: api-client
ecosystem: "[[Responder Web App]]"
service: "[[Responder Web App]]"
source: "responder_web_app/src/services/dispatchStream.ts"
routes:
  - "/api/v1/responders/socket.io"
listens:
  - "[[socket-dispatch-assigned (Responder Service)]]"
  - "[[socket-dispatch-updated]]"
  - "[[socket-dispatch-revoked]]"
injects:
  - "[[ResponderAuth]]"
  - "[[ResponderSocketIoController]]"
generated: true
---

**Responsibility:**
Opens the authorized socket.io-client connection (long-polling only, with the bearer token) and reconnects with backoff and a fresh token. Parses the snapshot and dispatch events.

**Network & Events:**
- **Routes:** /api/v1/responders/socket.io -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client responder-app (ROLE_RESPONDER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Listens for [[socket-dispatch-assigned (Responder Service)]], [[socket-dispatch-updated]], [[socket-dispatch-revoked]]

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderAuth]], [[ResponderSocketIoController]]
- Source: `responder_web_app/src/services/dispatchStream.ts`
