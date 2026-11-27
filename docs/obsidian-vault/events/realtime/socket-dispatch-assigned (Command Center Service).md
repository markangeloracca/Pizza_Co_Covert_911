---
tags: [socket-event]
type: realtime-event
ecosystem: "[[Realtime Events]]"
aliases:
  - "dispatch:assigned"
transport: "Socket.IO"
wire_name: "dispatch:assigned"
emitters:
  - "[[SocketIoRealtimeBroadcaster]]"
listeners:
  - "[[useCommandCenterSocket]]"
generated: true
---

**Responsibility:**
Pushes a new dispatch assignment to the dashboard.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Socket.IO event `dispatch:assigned` on /socket.io, emitted by [[SocketIoRealtimeBroadcaster]], received by [[useCommandCenterSocket]]

**Data & Dependencies:**
- Uses: None
- Injects: None
