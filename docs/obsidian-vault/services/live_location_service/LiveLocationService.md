---
tags: [service]
type: service
ecosystem: "[[Live Location Service]]"
service: "[[Live Location Service]]"
source: "live_location_service/src/main/java/com/pizzaco/livelocation/service/LiveLocationService.java"
injects:
  - "[[CallerLocationEventPublisher]]"
  - "[[CallerLocationRepository]]"
implements:
  - "[[LiveLocationOperations]]"
generated: true
---

**Responsibility:**
Validates pings, saves them, publishes the caller location event and caches the latest position per user.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[CallerLocationEventPublisher]], [[CallerLocationRepository]]
- Implements: [[LiveLocationOperations]]
- Source: `live_location_service/src/main/java/com/pizzaco/livelocation/service/LiveLocationService.java`
