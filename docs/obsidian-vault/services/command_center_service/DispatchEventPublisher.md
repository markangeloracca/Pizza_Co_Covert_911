---
tags: [service]
type: interface
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/DispatchEventPublisher.java"
implemented_by:
  - "[[CommandCenterKafkaProducer]]"
generated: true
---

**Responsibility:**
Outbound publisher interface for dispatch assignments.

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
- Implemented by: [[CommandCenterKafkaProducer]]
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/DispatchEventPublisher.java`
