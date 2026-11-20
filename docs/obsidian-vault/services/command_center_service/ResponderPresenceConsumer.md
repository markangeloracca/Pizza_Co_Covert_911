---
tags: [service]
type: kafka-consumer
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/ResponderPresenceConsumer.java"
consumes:
  - "[[topic-responders-presence-updated]]"
injects:
  - "[[ResponderPresenceProcessor]]"
generated: true
---

**Responsibility:**
Kafka listener for responder duty status and location.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: [[topic-responders-presence-updated]]
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderPresenceProcessor]]
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/ResponderPresenceConsumer.java`
