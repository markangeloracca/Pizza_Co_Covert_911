---
tags: [service]
type: kafka-producer
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/CommandCenterKafkaProducer.java"
produces:
  - "[[topic-dispatches-assigned]]"
  - "[[topic-dispatches-withdrawn]]"
implements:
  - "[[DispatchEventPublisher]]"
generated: true
---

**Responsibility:**
Kafka producer that sends assignments to [[topic-dispatches-assigned]] keyed by incidentId.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: [[topic-dispatches-assigned]], [[topic-dispatches-withdrawn]]
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Implements: [[DispatchEventPublisher]]
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/CommandCenterKafkaProducer.java`
