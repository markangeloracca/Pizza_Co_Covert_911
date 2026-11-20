---
tags: [service]
type: config
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/config/SchedulingConfig.java"
generated: true
---

**Responsibility:**
Enables @Scheduled so [[ResponderNotificationHub]] can send keep-alives.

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
- Source: `responder_service/src/main/java/com/pizzaco/responder/config/SchedulingConfig.java`
