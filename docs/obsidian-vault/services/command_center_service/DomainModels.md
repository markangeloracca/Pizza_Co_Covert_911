---
tags: [service]
type: model
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/model/DomainModels.java"
generated: true
---

**Responsibility:**
Records for Incident, ResponderUnit (with lastSeenAt, unavailableReason and unavailableUntil), DispatchAssignment, location breadcrumbs, and the manual-assign, triage-override and simulate requests.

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
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/model/DomainModels.java`
