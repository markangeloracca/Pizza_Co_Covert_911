---
tags: [service]
type: kafka-consumer
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/DispatchStatusConsumer.java"
consumes:
  - "[[topic-dispatches-status-changed]]"
injects:
  - "[[DispatchStatusProcessor]]"
generated: true
---

**Responsibility:**
Kafka listener for responder accept, decline and progress events.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: [[topic-dispatches-status-changed]]
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[DispatchStatusProcessor]]
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/DispatchStatusConsumer.java`
