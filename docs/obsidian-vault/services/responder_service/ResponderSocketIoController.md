---
tags: [controller]
type: rest-controller
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/controller/ResponderSocketIoController.java"
routes:
  - "GET /api/v1/responders/socket.io"
  - "POST /api/v1/responders/socket.io"
injects:
  - "[[ResponderSocketIoBroadcaster]]"
  - "[[ResponderDispatchOperations]]"
generated: true
---

**Responsibility:**
Serves the Engine.IO v4 long-polling transport for responder alerts (GET/POST /api/v1/responders/socket.io) and hands requests to [[ResponderSocketIoBroadcaster]]. It sits under the gateway's ROLE_RESPONDER route, so every poll needs a responder token.

**Network & Events:**
- **Routes:** GET /api/v1/responders/socket.io; POST /api/v1/responders/socket.io -> Routed via [[Spring API Gateway]]
- **Security:** Requires ROLE_RESPONDER (checked at the gateway); identity arrives as X-User-* headers -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Transport (Engine.IO long-polling, /api/v1/responders/socket.io) for every responder Socket.IO event

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderSocketIoBroadcaster]], [[ResponderDispatchOperations]]
- Source: `responder_service/src/main/java/com/pizzaco/responder/controller/ResponderSocketIoController.java`
