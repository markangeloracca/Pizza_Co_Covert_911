---
tags: [service]
type: interface
ecosystem: "[[Live Location Service]]"
service: "[[Live Location Service]]"
source: "live_location_service/src/main/java/com/pizzaco/livelocation/messaging/CallerLocationEventPublisher.java"
implemented_by:
  - "[[LiveLocationKafkaProducer]]"
generated: true
---

**Responsibility:**
Outbound interface for caller location events.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Implemented by: [[LiveLocationKafkaProducer]]
- Source: `live_location_service/src/main/java/com/pizzaco/livelocation/messaging/CallerLocationEventPublisher.java`
