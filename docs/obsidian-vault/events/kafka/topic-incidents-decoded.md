---
tags: [kafka-topic]
type: kafka-topic
ecosystem: "[[Kafka Topics]]"
uses:
  - "[[Kafka Broker]]"
aliases:
  - "incidents.decoded"
kafka_topic: "incidents.decoded"
key: "userId"
producers:
  - "[[KafkaDecodedIncidentPublisher]]"
consumers:
  - "[[IncidentDecodedConsumer]]"
generated: true
---

**Responsibility:**
Kafka topic `incidents.decoded`, keyed by `userId`. An order decoded into an emergency incident. Payload: [[IncidentDecodedEvent]].

- Producers: [[KafkaDecodedIncidentPublisher]]
- Consumers: [[IncidentDecodedConsumer]]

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
