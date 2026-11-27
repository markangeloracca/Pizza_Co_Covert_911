---
tags: [service]
type: enum
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/model/ResponderState.java"
generated: true
---

**Responsibility:**
Responder enum: OFF_DUTY, AVAILABLE, RESERVED (offered a dispatch), BUSY (accepted), UNAVAILABLE (on duty but asked for a mid-call transfer; never matched or assignable until it clears). See [[Incident Lifecycle]].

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
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/model/ResponderState.java`
