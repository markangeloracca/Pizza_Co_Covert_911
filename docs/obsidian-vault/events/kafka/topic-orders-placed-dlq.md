---
tags: [kafka-topic]
type: kafka-topic
ecosystem: "[[Kafka Topics]]"
uses:
  - "[[Kafka Broker]]"
aliases:
  - "orders.placed.dlq"
kafka_topic: "orders.placed.dlq"
key: "userId"
producers:
  - "[[KafkaConfig (Order Incident Adapter Service)]]"
generated: true
---

**Responsibility:**
Kafka topic `orders.placed.dlq`, keyed by `userId`. Orders the adapter could not decode after retries, parked for manual review.

- Producers: [[KafkaConfig (Order Incident Adapter Service)]]
- Consumers: None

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
