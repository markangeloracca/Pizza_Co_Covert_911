---
tags: [service]
type: enum
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/model/IncidentState.java"
generated: true
---

**Responsibility:**
Incident lifecycle enum: NEW, TRIAGED, NEEDS_REVIEW, AWAITING_RESPONDER, DISPATCHED, ACCEPTED, EN_ROUTE, ON_SCENE, RESOLVED. See [[Incident Lifecycle]].

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/model/IncidentState.java`
