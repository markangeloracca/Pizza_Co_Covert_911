---
tags: [socket-event]
type: realtime-event
ecosystem: "[[Realtime Events]]"
aliases:
  - "dispatch:assigned"
transport: "SSE"
wire_name: "dispatch:assigned"
emitters:
  - "[[ResponderNotificationHub]]"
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
- **Websockets:** SSE event `dispatch:assigned` on GET /api/v1/responders/stream, emitted by [[ResponderNotificationHub]], received by [[dispatchStream]], [[useDispatchFeed]]

**Data & Dependencies:**
- Uses: None
- Injects: None
