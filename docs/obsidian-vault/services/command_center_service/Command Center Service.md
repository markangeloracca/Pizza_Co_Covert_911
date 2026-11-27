---
tags: [microservice]
type: microservice
ecosystem: "[[Pizza Ecosystem]]"
source: "command_center_service/"
routes:
  - "GET /api/v1/dispatch/incidents"
  - "GET /api/v1/dispatch/incidents/{incidentId}"
  - "POST /api/v1/dispatch/incidents/{incidentId}/assign"
  - "PATCH /api/v1/dispatch/incidents/{incidentId}/triage"
  - "POST /api/v1/dispatch/incidents/simulate"
  - "POST /api/v1/dispatch/responders/presence"
  - "GET /api/v1/dispatch/responders"
  - "GET /api/v1/dispatch/assignments"
  - "GET /socket.io"
  - "POST /socket.io"
produces:
  - "[[topic-incidents-decoded-dlq]]"
  - "[[topic-dispatches-assigned]]"
  - "[[topic-dispatches-withdrawn]]"
consumes:
  - "[[topic-callers-location-updated]]"
  - "[[topic-dispatches-status-changed]]"
  - "[[topic-incidents-decoded]]"
  - "[[topic-responders-presence-updated]]"
emits:
  - "[[socket-incident-created]]"
  - "[[socket-incident-updated]]"
  - "[[socket-incident-location-updated]]"
  - "[[socket-responder-updated]]"
  - "[[socket-dispatch-assigned (Command Center Service)]]"
  - "[[socket-dispatch-status-changed]]"
uses:
  - "[[command_center_db]]"
port: "8084"
generated: true
---

**Responsibility:**
Dispatch brain (port 8084). Turns decoded incidents into tracked incidents, matches the nearest available responder that has been heard from recently, handles declines, mid-call transfer requests, situation updates, cancellations and caller location, takes silent units off duty, and streams every change to the dispatcher dashboard. See [[Incident Lifecycle]].

**Network & Events:**
- **Routes:** GET /api/v1/dispatch/incidents; GET /api/v1/dispatch/incidents/{incidentId}; POST /api/v1/dispatch/incidents/{incidentId}/assign; PATCH /api/v1/dispatch/incidents/{incidentId}/triage; POST /api/v1/dispatch/incidents/simulate; POST /api/v1/dispatch/responders/presence; GET /api/v1/dispatch/responders; GET /api/v1/dispatch/assignments; GET /socket.io; POST /socket.io -> Routed via [[Spring API Gateway]]
- **Security:** Open at the gateway: no role rule yet (see Known gaps in CLAUDE.md) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: [[topic-incidents-decoded-dlq]], [[topic-dispatches-assigned]], [[topic-dispatches-withdrawn]]
  - Consumes: [[topic-callers-location-updated]], [[topic-dispatches-status-changed]], [[topic-incidents-decoded]], [[topic-responders-presence-updated]]
- **Websockets:** Emits [[socket-incident-created]], [[socket-incident-updated]], [[socket-incident-location-updated]], [[socket-responder-updated]], [[socket-dispatch-assigned (Command Center Service)]], [[socket-dispatch-status-changed]]

**Data & Dependencies:**
- Uses: [[command_center_db]]
- Injects: None
- Source: `command_center_service/`

## Members

- **application:** [[CommandCenterServiceApplication]]
- **component:** [[HaversineNearestResponderStrategy]], [[SocketIoRealtimeBroadcaster]]
- **config:** [[OpenApiConfig (Command Center Service)]]
- **enum:** [[IncidentCategory (Command Center Service)]], [[IncidentState]], [[IncidentStatus (Command Center Service)]], [[PriorityLevel (Command Center Service)]], [[ResponderState]], [[SuspectStatus (Command Center Service)]]
- **exception-handler:** [[CommandCenterExceptionHandler]]
- **interface:** [[CallerLocationProcessor]], [[DispatchEventPublisher]], [[DispatchOperations]], [[DispatchStatusProcessor]], [[IncidentEventProcessor]], [[RealtimeEventBroadcaster]], [[ResponderMatchingStrategy]], [[ResponderPresenceProcessor]]
- **kafka-consumer:** [[CallerLocationConsumer]], [[DispatchStatusConsumer]], [[IncidentDecodedConsumer]], [[ResponderPresenceConsumer]]
- **kafka-producer:** [[CommandCenterKafkaProducer]], [[KafkaConfig (Command Center Service)]]
- **model:** [[DomainModels]], [[KafkaEvents]]
- **repository:** [[DispatchAssignmentRepository]], [[IncidentRepository]], [[ResponderRepository]]
- **rest-controller:** [[DispatchController]], [[SocketIoController]]
- **service:** [[CommandCenterService]]

```dataview
TABLE type, routes, produces, consumes, injects
FROM "services/command_center_service"
WHERE file.name != this.file.name
SORT type, file.name
```
