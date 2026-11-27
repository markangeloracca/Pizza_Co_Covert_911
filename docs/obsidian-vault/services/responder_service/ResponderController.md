---
tags: [controller]
type: rest-controller
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/controller/ResponderController.java"
routes:
  - "POST /api/v1/responders/session/login"
  - "POST /api/v1/responders/session/logout"
  - "POST /api/v1/responders/presence"
  - "GET /api/v1/responders/dispatches"
  - "POST /api/v1/responders/dispatches/{dispatchId}/accept"
  - "POST /api/v1/responders/dispatches/{dispatchId}/decline"
  - "PATCH /api/v1/responders/dispatches/{dispatchId}/status"
injects:
  - "[[ResponderDispatchOperations]]"
generated: true
---

**Responsibility:**
REST controller for responders: shift sign-in and sign-out logging, presence, inbox, accept, decline and status updates. The dispatch id is the incident id. Live alerts go through [[ResponderSocketIoController]].

**Network & Events:**
- **Routes:** POST /api/v1/responders/session/login; POST /api/v1/responders/session/logout; POST /api/v1/responders/presence; GET /api/v1/responders/dispatches; POST /api/v1/responders/dispatches/{dispatchId}/accept; POST /api/v1/responders/dispatches/{dispatchId}/decline; PATCH /api/v1/responders/dispatches/{dispatchId}/status -> Routed via [[Spring API Gateway]]
- **Security:** Requires ROLE_RESPONDER (checked at the gateway); identity arrives as X-User-* headers -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderDispatchOperations]]
- Source: `responder_service/src/main/java/com/pizzaco/responder/controller/ResponderController.java`
