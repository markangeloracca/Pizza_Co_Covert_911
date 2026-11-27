---
tags: [socket-event]
type: realtime-event
ecosystem: "[[Realtime Events]]"
aliases:
  - "incident:updated"
transport: "Socket.IO"
wire_name: "incident:updated"
emitters:
  - "[[SocketIoRealtimeBroadcaster]]"
listeners:
  - "[[useCommandCenterSocket]]"
generated: true
---

**Responsibility:**
Pushes any incident change (triage, state, situation update, cancellation).

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Socket.IO event `incident:updated` on /socket.io, emitted by [[SocketIoRealtimeBroadcaster]], received by [[useCommandCenterSocket]]

**Data & Dependencies:**
- Uses: None
- Injects: None
