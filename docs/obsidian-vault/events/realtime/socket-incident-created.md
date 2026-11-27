---
tags: [socket-event]
type: realtime-event
ecosystem: "[[Realtime Events]]"
aliases:
  - "incident:created"
transport: "Socket.IO"
wire_name: "incident:created"
emitters:
  - "[[SocketIoRealtimeBroadcaster]]"
listeners:
  - "[[useCommandCenterSocket]]"
generated: true
---

**Responsibility:**
Pushes a newly created incident to the dispatcher dashboard.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Socket.IO event `incident:created` on /socket.io, emitted by [[SocketIoRealtimeBroadcaster]], received by [[useCommandCenterSocket]]

**Data & Dependencies:**
- Uses: None
- Injects: None
