---
tags: [service]
type: model
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/model/KafkaEvents.java"
generated: true
---

**Responsibility:**
Records for every event the command center reads or writes. ResponderPresenceEvent carries an optional `ready` flag that clears a mid-call issue.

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
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/model/KafkaEvents.java`
