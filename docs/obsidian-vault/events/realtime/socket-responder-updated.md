---
tags: [socket-event]
type: realtime-event
ecosystem: "[[Realtime Events]]"
aliases:
  - "responder:updated"
transport: "Socket.IO"
wire_name: "responder:updated"
emitters:
  - "[[SocketIoRealtimeBroadcaster]]"
listeners:
  - "[[useCommandCenterSocket]]"
generated: true
---

**Responsibility:**
Pushes a responder unit's new state, position, last-seen time or unavailability reason.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Socket.IO event `responder:updated` on /socket.io, emitted by [[SocketIoRealtimeBroadcaster]], received by [[useCommandCenterSocket]]

**Data & Dependencies:**
- Uses: None
- Injects: None
