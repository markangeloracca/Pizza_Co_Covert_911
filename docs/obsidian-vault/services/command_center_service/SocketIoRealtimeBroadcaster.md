---
tags: [service]
type: component
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/SocketIoRealtimeBroadcaster.java"
emits:
  - "[[socket-incident-created]]"
  - "[[socket-incident-updated]]"
  - "[[socket-incident-location-updated]]"
  - "[[socket-responder-updated]]"
  - "[[socket-dispatch-assigned (Command Center Service)]]"
  - "[[socket-dispatch-status-changed]]"
implements:
  - "[[RealtimeEventBroadcaster]]"
generated: true
---

**Responsibility:**
Hand-written Engine.IO v4 / Socket.IO v4 server over HTTP long-polling. Tracks client sessions, queues packets and emits incident, responder and dispatch events to every connected dashboard.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Emits [[socket-incident-created]], [[socket-incident-updated]], [[socket-incident-location-updated]], [[socket-responder-updated]], [[socket-dispatch-assigned (Command Center Service)]], [[socket-dispatch-status-changed]]

**Data & Dependencies:**
- Uses: None
- Injects: None
- Implements: [[RealtimeEventBroadcaster]]
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/SocketIoRealtimeBroadcaster.java`
