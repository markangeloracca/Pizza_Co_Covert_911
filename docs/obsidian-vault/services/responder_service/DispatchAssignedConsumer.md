---
tags: [service]
type: kafka-consumer
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/messaging/DispatchAssignedConsumer.java"
consumes:
  - "[[topic-dispatches-assigned]]"
injects:
  - "[[ResponderDispatchOperations]]"
generated: true
---

**Responsibility:**
Kafka listener that deduplicates assignments and records them in the responder's inbox.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: [[topic-dispatches-assigned]]
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderDispatchOperations]]
- Source: `responder_service/src/main/java/com/pizzaco/responder/messaging/DispatchAssignedConsumer.java`
