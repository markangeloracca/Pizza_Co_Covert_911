---
tags: [service]
type: interface
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/RealtimeEventBroadcaster.java"
implemented_by:
  - "[[SocketIoRealtimeBroadcaster]]"
generated: true
---

**Responsibility:**
Outbound interface for pushing live updates to the dashboard.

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
- Implemented by: [[SocketIoRealtimeBroadcaster]]
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/RealtimeEventBroadcaster.java`
