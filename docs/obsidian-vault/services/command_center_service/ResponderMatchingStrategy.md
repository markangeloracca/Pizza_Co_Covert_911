---
tags: [service]
type: interface
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/service/ResponderMatchingStrategy.java"
implemented_by:
  - "[[HaversineNearestResponderStrategy]]"
generated: true
---

**Responsibility:**
Strategy interface for picking a responder for an incident.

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
- Implemented by: [[HaversineNearestResponderStrategy]]
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/service/ResponderMatchingStrategy.java`
