---
tags: [socket-event]
type: realtime-event
ecosystem: "[[Realtime Events]]"
aliases:
  - "dispatch:updated"
transport: "Socket.IO"
wire_name: "dispatch:updated"
emitters:
  - "[[ResponderSocketIoBroadcaster]]"
listeners:
  - "[[dispatchStream]]"
  - "[[useDispatchFeed]]"
generated: true
---

**Responsibility:**
Tells a responder's devices that one of their dispatches changed (status, or details such as a priority escalation).

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Socket.IO event `dispatch:updated` on /api/v1/responders/socket.io, emitted by [[ResponderSocketIoBroadcaster]], received by [[dispatchStream]], [[useDispatchFeed]]

**Data & Dependencies:**
- Uses: None
- Injects: None
