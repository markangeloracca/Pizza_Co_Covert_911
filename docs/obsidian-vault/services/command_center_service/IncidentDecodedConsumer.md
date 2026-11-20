---
tags: [service]
type: kafka-consumer
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/IncidentDecodedConsumer.java"
consumes:
  - "[[topic-incidents-decoded]]"
injects:
  - "[[IncidentEventProcessor]]"
generated: true
---

**Responsibility:**
Kafka listener that deduplicates decoded incidents by eventId and passes them to the incident processor.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: [[topic-incidents-decoded]]
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[IncidentEventProcessor]]
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/IncidentDecodedConsumer.java`
