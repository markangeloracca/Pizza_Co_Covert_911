---
tags: [service]
type: kafka-producer
ecosystem: "[[Live Location Service]]"
service: "[[Live Location Service]]"
source: "live_location_service/src/main/java/com/pizzaco/livelocation/messaging/LiveLocationKafkaProducer.java"
produces:
  - "[[topic-callers-location-updated]]"
implements:
  - "[[CallerLocationEventPublisher]]"
generated: true
---

**Responsibility:**
Kafka producer that sends caller location events to [[topic-callers-location-updated]] keyed by userId and waits for the ack. Logs IDs only.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: [[topic-callers-location-updated]]
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Implements: [[CallerLocationEventPublisher]]
- Source: `live_location_service/src/main/java/com/pizzaco/livelocation/messaging/LiveLocationKafkaProducer.java`
