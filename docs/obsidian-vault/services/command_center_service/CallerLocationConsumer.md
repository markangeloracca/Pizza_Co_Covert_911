---
tags: [service]
type: kafka-consumer
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/CallerLocationConsumer.java"
consumes:
  - "[[topic-callers-location-updated]]"
injects:
  - "[[CallerLocationProcessor]]"
generated: true
---

**Responsibility:**
Kafka listener for caller GPS pings, attached to the caller's open incident.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: [[topic-callers-location-updated]]
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[CallerLocationProcessor]]
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/CallerLocationConsumer.java`
