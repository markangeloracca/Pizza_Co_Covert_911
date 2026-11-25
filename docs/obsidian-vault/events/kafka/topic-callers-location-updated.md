---
tags: [kafka-topic]
type: kafka-topic
ecosystem: "[[Kafka Topics]]"
uses:
  - "[[Kafka Broker]]"
aliases:
  - "callers.location-updated"
kafka_topic: "callers.location-updated"
key: "userId"
producers:
  - "[[LiveLocationKafkaProducer]]"
consumers:
  - "[[CallerLocationConsumer]]"
generated: true
---

**Responsibility:**
Kafka topic `callers.location-updated`, keyed by `userId`. A caller's live GPS ping while an order is active. Payload: [[LiveLocationModels]].

- Producers: [[LiveLocationKafkaProducer]]
- Consumers: [[CallerLocationConsumer]]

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
