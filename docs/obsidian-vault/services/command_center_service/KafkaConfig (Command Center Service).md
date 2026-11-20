---
tags: [service]
type: kafka-producer
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/config/KafkaConfig.java"
produces:
  - "[[topic-incidents-decoded-dlq]]"
generated: true
---

**Responsibility:**
Listener container factories for the consumed topics, with a DeadLetterPublishingRecoverer that sends failed incidents to incidents.decoded.dlq.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: [[topic-incidents-decoded-dlq]]
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/config/KafkaConfig.java`
