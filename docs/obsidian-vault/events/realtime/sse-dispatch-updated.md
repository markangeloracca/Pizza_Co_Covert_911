---
tags: [socket-event]
type: realtime-event
ecosystem: "[[Realtime Events]]"
aliases:
  - "dispatch:updated"
transport: "SSE"
wire_name: "dispatch:updated"
emitters:
  - "[[ResponderNotificationHub]]"
listeners:
  - "[[dispatchStream]]"
  - "[[useDispatchFeed]]"
generated: true
---

**Responsibility:**
Tells a responder's devices that one of their dispatches changed status.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** SSE event `dispatch:updated` on GET /api/v1/responders/stream, emitted by [[ResponderNotificationHub]], received by [[dispatchStream]], [[useDispatchFeed]]

**Data & Dependencies:**
- Uses: None
- Injects: None
