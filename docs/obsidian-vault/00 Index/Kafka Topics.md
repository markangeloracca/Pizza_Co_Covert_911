---
tags: [kafka-topic]
type: index
ecosystem: "[[Pizza Ecosystem]]"
uses:
  - "[[Kafka Broker]]"
injects:
  - "[[topic-orders-placed]]"
  - "[[topic-dispatches-assigned]]"
  - "[[topic-dispatches-status-changed]]"
  - "[[topic-orders-placed-dlq]]"
  - "[[topic-incidents-decoded]]"
  - "[[topic-incidents-decoded-dlq]]"
  - "[[topic-responders-presence-updated]]"
  - "[[topic-callers-location-updated]]"
  - "[[topic-dispatches-withdrawn]]"
generated: true
---

**Responsibility:**
Index of every Kafka topic with its key, producers and consumers.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: [[Kafka Broker]]
- Injects: [[topic-orders-placed]], [[topic-dispatches-assigned]], [[topic-dispatches-status-changed]], [[topic-orders-placed-dlq]], [[topic-incidents-decoded]], [[topic-incidents-decoded-dlq]], [[topic-responders-presence-updated]], [[topic-callers-location-updated]], [[topic-dispatches-withdrawn]]

```dataview
TABLE kafka_topic AS Topic, key AS Key, producers AS Producers, consumers AS Consumers
FROM "events/kafka"
SORT file.name
```
