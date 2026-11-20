---
tags: [service]
type: service
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/service/CommandCenterService.java"
injects:
  - "[[DispatchEventPublisher]]"
  - "[[ResponderMatchingStrategy]]"
  - "[[RealtimeEventBroadcaster]]"
  - "[[IncidentRepository]]"
  - "[[ResponderRepository]]"
  - "[[DispatchAssignmentRepository]]"
implements:
  - "[[IncidentEventProcessor]]"
  - "[[ResponderPresenceProcessor]]"
  - "[[DispatchStatusProcessor]]"
  - "[[CallerLocationProcessor]]"
  - "[[DispatchOperations]]"
generated: true
---

**Responsibility:**
Incident and responder state machine ([[Incident Lifecycle]]). Creates or merges incidents, handles verified cancellations and duress, picks responders, reserves and frees them, reassigns on decline, records assignments and caller breadcrumbs, and broadcasts each change.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[DispatchEventPublisher]], [[ResponderMatchingStrategy]], [[RealtimeEventBroadcaster]], [[IncidentRepository]], [[ResponderRepository]], [[DispatchAssignmentRepository]]
- Implements: [[IncidentEventProcessor]], [[ResponderPresenceProcessor]], [[DispatchStatusProcessor]], [[CallerLocationProcessor]], [[DispatchOperations]]
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/service/CommandCenterService.java`
