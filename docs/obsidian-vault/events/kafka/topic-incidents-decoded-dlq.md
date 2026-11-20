---
tags: [kafka-topic]
type: kafka-topic
ecosystem: "[[Kafka Topics]]"
uses:
  - "[[Kafka Broker]]"
aliases:
  - "incidents.decoded.dlq"
kafka_topic: "incidents.decoded.dlq"
key: "userId"
producers:
  - "[[KafkaConfig (Command Center Service)]]"
generated: true
---

**Responsibility:**
Kafka topic `incidents.decoded.dlq`, keyed by `userId`. Decoded incidents the command center failed to process after retries.

- Producers: [[KafkaConfig (Command Center Service)]]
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
