---
tags: [service]
type: component
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/service/HaversineNearestResponderStrategy.java"
implements:
  - "[[ResponderMatchingStrategy]]"
generated: true
---

**Responsibility:**
Picks the nearest AVAILABLE responder by Haversine great-circle distance, skipping responders who already declined the incident.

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
- Implements: [[ResponderMatchingStrategy]]
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/service/HaversineNearestResponderStrategy.java`
