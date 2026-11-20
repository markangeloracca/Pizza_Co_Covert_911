---
tags: [kafka-topic]
type: kafka-topic
ecosystem: "[[Kafka Topics]]"
uses:
  - "[[Kafka Broker]]"
aliases:
  - "dispatches.status-changed"
kafka_topic: "dispatches.status-changed"
key: "incidentId"
producers:
  - "[[ResponderKafkaProducer]]"
consumers:
  - "[[DispatchProgressConsumer]]"
  - "[[DispatchStatusConsumer]]"
generated: true
---

**Responsibility:**
Kafka topic `dispatches.status-changed`, keyed by `incidentId`. Responder accepted, declined, is en route, on scene or resolved. Payload: [[ResponderModels]].

- Producers: [[ResponderKafkaProducer]]
- Consumers: [[DispatchProgressConsumer]], [[DispatchStatusConsumer]]

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: [[Kafka Broker]]
- Injects: None
