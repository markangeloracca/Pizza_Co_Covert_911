---
tags: [kafka-topic]
type: kafka-topic
ecosystem: "[[Kafka Topics]]"
uses:
  - "[[Kafka Broker]]"
aliases:
  - "responders.presence-updated"
kafka_topic: "responders.presence-updated"
key: "responderId"
producers:
  - "[[ResponderKafkaProducer]]"
consumers:
  - "[[ResponderPresenceConsumer]]"
generated: true
---

**Responsibility:**
Kafka topic `responders.presence-updated`, keyed by `responderId`. A responder's latest duty status and GPS position (log-compacted). Payload: [[ResponderModels]].

- Producers: [[ResponderKafkaProducer]]
- Consumers: [[ResponderPresenceConsumer]]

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
