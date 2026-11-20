---
tags: [kafka-topic]
type: kafka-topic
ecosystem: "[[Kafka Topics]]"
uses:
  - "[[Kafka Broker]]"
aliases:
  - "dispatches.assigned"
kafka_topic: "dispatches.assigned"
key: "incidentId"
producers:
  - "[[CommandCenterKafkaProducer]]"
consumers:
  - "[[DispatchProgressConsumer]]"
  - "[[DispatchAssignedConsumer]]"
generated: true
---

**Responsibility:**
Kafka topic `dispatches.assigned`, keyed by `incidentId`. A responder has been assigned (or reassigned) to an incident. Payload: [[KafkaEvents]].

- Producers: [[CommandCenterKafkaProducer]]
- Consumers: [[DispatchProgressConsumer]], [[DispatchAssignedConsumer]]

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
