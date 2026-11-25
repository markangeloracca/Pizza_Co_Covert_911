---
tags: [microservice]
type: microservice
ecosystem: "[[Pizza Ecosystem]]"
source: "responder_service/"
routes:
  - "POST /api/v1/responders/presence"
  - "GET /api/v1/responders/stream"
  - "GET /api/v1/responders/dispatches"
  - "POST /api/v1/responders/dispatches/{dispatchId}/accept"
  - "POST /api/v1/responders/dispatches/{dispatchId}/decline"
  - "PATCH /api/v1/responders/dispatches/{dispatchId}/status"
produces:
  - "[[topic-responders-presence-updated]]"
  - "[[topic-dispatches-status-changed]]"
consumes:
  - "[[topic-dispatches-assigned]]"
emits:
  - "[[sse-dispatch-assigned]]"
  - "[[sse-dispatch-updated]]"
  - "[[sse-dispatch-revoked]]"
uses:
  - "[[responder_db]]"
port: "8086"
generated: true
---

**Responsibility:**
Responder backend (port 8086). Records duty status and GPS, keeps each responder's dispatch inbox with status history, validates status transitions, and streams dispatch changes to devices over SSE.

**Network & Events:**
- **Routes:** POST /api/v1/responders/presence; GET /api/v1/responders/stream; GET /api/v1/responders/dispatches; POST /api/v1/responders/dispatches/{dispatchId}/accept; POST /api/v1/responders/dispatches/{dispatchId}/decline; PATCH /api/v1/responders/dispatches/{dispatchId}/status -> Routed via [[Spring API Gateway]]
- **Security:** Requires ROLE_RESPONDER (checked at the gateway); identity arrives as X-User-* headers -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: [[topic-responders-presence-updated]], [[topic-dispatches-status-changed]]
  - Consumes: [[topic-dispatches-assigned]]
- **Websockets:** Emits [[sse-dispatch-assigned]], [[sse-dispatch-updated]], [[sse-dispatch-revoked]]

**Data & Dependencies:**
- Uses: [[responder_db]]
- Injects: None
- Source: `responder_service/`

## Members

- **application:** [[ResponderServiceApplication]]
- **component:** [[ResponderNotificationHub]]
- **config:** [[OpenApiConfig (Responder Service)]], [[SchedulingConfig]]
- **enum:** [[DispatchLifecycle]]
- **exception:** [[DispatchTransitionException]], [[EventRelayException (Responder Service)]]
- **exception-handler:** [[ResponderExceptionHandler]]
- **interface:** [[DispatchStatusEventPublisher]], [[ResponderDispatchNotifier]], [[ResponderDispatchOperations]], [[ResponderPresenceEventPublisher]]
- **kafka-consumer:** [[DispatchAssignedConsumer]]
- **kafka-producer:** [[ResponderKafkaProducer]]
- **model:** [[ResponderModels]]
- **repository:** [[ResponderDispatchRepository]]
- **rest-controller:** [[ResponderController]]
- **service:** [[ResponderDispatchService]]

```dataview
TABLE type, routes, produces, consumes, injects
FROM "services/responder_service"
WHERE file.name != this.file.name
SORT type, file.name
```
