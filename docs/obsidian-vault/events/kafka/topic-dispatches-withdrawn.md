---
tags: [kafka-topic]
type: kafka-topic
ecosystem: "[[Kafka Topics]]"
uses:
  - "[[Kafka Broker]]"
aliases:
  - "dispatches.withdrawn"
kafka_topic: "dispatches.withdrawn"
key: "incidentId"
producers:
  - "[[CommandCenterKafkaProducer]]"
consumers:
  - "[[DispatchWithdrawnConsumer]]"
generated: true
---

**Responsibility:**
Kafka topic `dispatches.withdrawn`, keyed by `incidentId`. The command center took an incident away from a unit without assigning another in the same step (safe-PIN cancel, unit off duty or silent). responder_service closes the unit's dispatch as `WITHDRAWN` and the portal drops it. Payload: [[KafkaEvents]].

- Producers: [[CommandCenterKafkaProducer]]
- Consumers: [[DispatchWithdrawnConsumer]]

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
