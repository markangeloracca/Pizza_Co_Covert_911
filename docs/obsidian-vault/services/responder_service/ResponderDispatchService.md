---
tags: [service]
type: service
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/service/ResponderDispatchService.java"
injects:
  - "[[ResponderPresenceEventPublisher]]"
  - "[[DispatchStatusEventPublisher]]"
  - "[[ResponderDispatchNotifier]]"
  - "[[ResponderDispatchRepository]]"
  - "[[ResponderActivityLogger]]"
implements:
  - "[[ResponderDispatchOperations]]"
generated: true
---

**Responsibility:**
Owns each responder's dispatches: records assignments, applies [[DispatchLifecycle]] transitions, publishes presence and status events (an action only counts once Kafka acks; presence passes the optional `ready` flag through), notifies devices, and logs every action to the activity log.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderPresenceEventPublisher]], [[DispatchStatusEventPublisher]], [[ResponderDispatchNotifier]], [[ResponderDispatchRepository]], [[ResponderActivityLogger]]
- Implements: [[ResponderDispatchOperations]]
- Source: `responder_service/src/main/java/com/pizzaco/responder/service/ResponderDispatchService.java`
