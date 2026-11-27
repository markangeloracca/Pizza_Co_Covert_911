---
tags: [microservice]
type: microservice
ecosystem: "[[Pizza Ecosystem]]"
source: "responder_service/"
routes:
  - "GET /api/v1/responders/archive"
  - "GET /api/v1/responders/archive/{incidentId}"
  - "GET /api/v1/responders/archive/shifts"
  - "GET /api/v1/responders/archive/shifts/{shiftId}"
  - "POST /api/v1/responders/session/login"
  - "POST /api/v1/responders/session/logout"
  - "POST /api/v1/responders/presence"
  - "GET /api/v1/responders/dispatches"
  - "POST /api/v1/responders/dispatches/{dispatchId}/accept"
  - "POST /api/v1/responders/dispatches/{dispatchId}/decline"
  - "PATCH /api/v1/responders/dispatches/{dispatchId}/status"
  - "GET /api/v1/responders/socket.io"
  - "POST /api/v1/responders/socket.io"
produces:
  - "[[topic-responders-presence-updated]]"
  - "[[topic-dispatches-status-changed]]"
consumes:
  - "[[topic-dispatches-assigned]]"
  - "[[topic-dispatches-withdrawn]]"
emits:
  - "[[socket-dispatch-assigned (Responder Service)]]"
  - "[[socket-dispatch-updated]]"
  - "[[socket-dispatch-revoked]]"
uses:
  - "[[responder_db]]"
port: "8086"
generated: true
---

**Responsibility:**
Responder backend (port 8086). Records duty status and GPS, keeps each responder's dispatch inbox with status history, validates status transitions, streams dispatch changes to devices over Socket.IO long-polling, and keeps a password-gated investigation archive of every responder action.

**Network & Events:**
- **Routes:** GET /api/v1/responders/archive; GET /api/v1/responders/archive/{incidentId}; GET /api/v1/responders/archive/shifts; GET /api/v1/responders/archive/shifts/{shiftId}; POST /api/v1/responders/session/login; POST /api/v1/responders/session/logout; POST /api/v1/responders/presence; GET /api/v1/responders/dispatches; POST /api/v1/responders/dispatches/{dispatchId}/accept; POST /api/v1/responders/dispatches/{dispatchId}/decline; PATCH /api/v1/responders/dispatches/{dispatchId}/status; GET /api/v1/responders/socket.io; POST /api/v1/responders/socket.io -> Routed via [[Spring API Gateway]]
- **Security:** Requires ROLE_RESPONDER (checked at the gateway); identity arrives as X-User-* headers -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: [[topic-responders-presence-updated]], [[topic-dispatches-status-changed]]
  - Consumes: [[topic-dispatches-assigned]], [[topic-dispatches-withdrawn]]
- **Websockets:** Emits [[socket-dispatch-assigned (Responder Service)]], [[socket-dispatch-updated]], [[socket-dispatch-revoked]]

**Data & Dependencies:**
- Uses: [[responder_db]]
- Injects: None
- Source: `responder_service/`

## Members

- **application:** [[ResponderServiceApplication]]
- **component:** [[ResponderActivityLogger]], [[ResponderSocketIoBroadcaster]]
- **config:** [[OpenApiConfig (Responder Service)]], [[SchedulingConfig]]
- **enum:** [[DispatchLifecycle]]
- **exception:** [[ArchiveAccessDeniedException]], [[DispatchTransitionException]], [[EventRelayException (Responder Service)]]
- **exception-handler:** [[ResponderExceptionHandler]]
- **interface:** [[DispatchStatusEventPublisher]], [[ResponderArchiveOperations]], [[ResponderDispatchNotifier]], [[ResponderDispatchOperations]], [[ResponderPresenceEventPublisher]]
- **kafka-consumer:** [[DispatchAssignedConsumer]], [[DispatchWithdrawnConsumer]]
- **kafka-producer:** [[ResponderKafkaProducer]]
- **model:** [[ArchiveModels]], [[ResponderModels]]
- **repository:** [[ResponderActivityLogRepository]], [[ResponderDispatchRepository]]
- **rest-controller:** [[ResponderArchiveController]], [[ResponderController]], [[ResponderSocketIoController]]
- **service:** [[ResponderArchiveService]], [[ResponderDispatchService]]

```dataview
TABLE type, routes, produces, consumes, injects
FROM "services/responder_service"
WHERE file.name != this.file.name
SORT type, file.name
```
