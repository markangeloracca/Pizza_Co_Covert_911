---
tags: [socket-event]
type: realtime-event
ecosystem: "[[Realtime Events]]"
aliases:
  - "dispatch:assigned"
transport: "Socket.IO"
wire_name: "dispatch:assigned"
emitters:
  - "[[ResponderSocketIoBroadcaster]]"
listeners:
  - "[[dispatchStream]]"
  - "[[useDispatchFeed]]"
generated: true
---

**Responsibility:**
Tells a responder's devices a new dispatch is waiting for accept or decline (sets off the alarm in the web app).

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Socket.IO event `dispatch:assigned` on /api/v1/responders/socket.io, emitted by [[ResponderSocketIoBroadcaster]], received by [[dispatchStream]], [[useDispatchFeed]]

**Data & Dependencies:**
- Uses: None
- Injects: None
