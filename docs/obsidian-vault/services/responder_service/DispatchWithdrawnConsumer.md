---
tags: [service]
type: kafka-consumer
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/messaging/DispatchWithdrawnConsumer.java"
consumes:
  - "[[topic-dispatches-withdrawn]]"
injects:
  - "[[ResponderDispatchOperations]]"
generated: true
---

**Responsibility:**
Kafka listener that deduplicates withdrawals and closes the responder's dispatch as WITHDRAWN.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: [[topic-dispatches-withdrawn]]
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderDispatchOperations]]
- Source: `responder_service/src/main/java/com/pizzaco/responder/messaging/DispatchWithdrawnConsumer.java`
