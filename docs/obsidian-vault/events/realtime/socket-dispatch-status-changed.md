---
tags: [socket-event]
type: realtime-event
ecosystem: "[[Realtime Events]]"
aliases:
  - "dispatch:status-changed"
transport: "Socket.IO"
wire_name: "dispatch:status-changed"
emitters:
  - "[[SocketIoRealtimeBroadcaster]]"
listeners:
  - "[[useCommandCenterSocket]]"
generated: true
---

**Responsibility:**
Pushes an assignment's status; emitted alongside every assignment record.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Socket.IO event `dispatch:status-changed` on /socket.io, emitted by [[SocketIoRealtimeBroadcaster]], received by [[useCommandCenterSocket]]

**Data & Dependencies:**
- Uses: None
- Injects: None
