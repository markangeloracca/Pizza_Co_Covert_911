---
tags: [socket-event]
type: realtime-event
ecosystem: "[[Realtime Events]]"
aliases:
  - "dispatch:revoked"
transport: "SSE"
wire_name: "dispatch:revoked"
emitters:
  - "[[ResponderNotificationHub]]"
listeners:
  - "[[dispatchStream]]"
  - "[[useDispatchFeed]]"
generated: true
---

**Responsibility:**
Tells a responder's devices that a dispatch was taken away (reassigned or cancelled).

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** SSE event `dispatch:revoked` on GET /api/v1/responders/stream, emitted by [[ResponderNotificationHub]], received by [[dispatchStream]], [[useDispatchFeed]]

**Data & Dependencies:**
- Uses: None
- Injects: None
