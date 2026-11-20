---
tags: [kafka-topic]
type: kafka-topic
ecosystem: "[[Kafka Topics]]"
uses:
  - "[[Kafka Broker]]"
aliases:
  - "orders.placed"
kafka_topic: "orders.placed"
key: "userId"
producers:
  - "[[OrderKafkaProducer]]"
consumers:
  - "[[OrderPlacedConsumer]]"
generated: true
---

**Responsibility:**
Kafka topic `orders.placed`, keyed by `userId`. A new, modified or cancel-requested covert pizza order (a potential emergency). Payload: [[OrderPlacedEvent (Order Service)]].

- Producers: [[OrderKafkaProducer]]
- Consumers: [[OrderPlacedConsumer]]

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
