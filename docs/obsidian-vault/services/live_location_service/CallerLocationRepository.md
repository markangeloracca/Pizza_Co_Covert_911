---
tags: [repository]
type: repository
ecosystem: "[[Live Location Service]]"
service: "[[Live Location Service]]"
source: "live_location_service/src/main/java/com/pizzaco/livelocation/repository/CallerLocationRepository.java"
uses:
  - "[[live_location_db]]"
generated: true
---

**Responsibility:**
JDBC repository that upserts the latest caller location and appends history.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: [[live_location_db]]
- Injects: None
- Source: `live_location_service/src/main/java/com/pizzaco/livelocation/repository/CallerLocationRepository.java`
