---
tags: [service]
type: kafka-producer
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/messaging/ResponderKafkaProducer.java"
produces:
  - "[[topic-responders-presence-updated]]"
  - "[[topic-dispatches-status-changed]]"
implements:
  - "[[ResponderPresenceEventPublisher]]"
  - "[[DispatchStatusEventPublisher]]"
generated: true
---

**Responsibility:**
Kafka producer for presence and dispatch status events. Waits up to 10 s for the broker ack.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: [[topic-responders-presence-updated]], [[topic-dispatches-status-changed]]
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Implements: [[ResponderPresenceEventPublisher]], [[DispatchStatusEventPublisher]]
- Source: `responder_service/src/main/java/com/pizzaco/responder/messaging/ResponderKafkaProducer.java`
