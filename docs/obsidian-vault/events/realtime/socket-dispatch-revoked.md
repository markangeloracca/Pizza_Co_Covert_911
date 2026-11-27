---
tags: [socket-event]
type: realtime-event
ecosystem: "[[Realtime Events]]"
aliases:
  - "dispatch:revoked"
transport: "Socket.IO"
wire_name: "dispatch:revoked"
emitters:
  - "[[ResponderSocketIoBroadcaster]]"
listeners:
  - "[[dispatchStream]]"
  - "[[useDispatchFeed]]"
generated: true
---

**Responsibility:**
Tells a responder's devices that a dispatch was taken away (reassigned to another unit).

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Socket.IO event `dispatch:revoked` on /api/v1/responders/socket.io, emitted by [[ResponderSocketIoBroadcaster]], received by [[dispatchStream]], [[useDispatchFeed]]

**Data & Dependencies:**
- Uses: None
- Injects: None
