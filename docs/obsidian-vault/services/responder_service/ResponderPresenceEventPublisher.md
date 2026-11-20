---
tags: [service]
type: interface
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/messaging/ResponderPresenceEventPublisher.java"
implemented_by:
  - "[[ResponderKafkaProducer]]"
generated: true
---

**Responsibility:**
Outbound interface for presence events.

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
- Implemented by: [[ResponderKafkaProducer]]
- Source: `responder_service/src/main/java/com/pizzaco/responder/messaging/ResponderPresenceEventPublisher.java`
