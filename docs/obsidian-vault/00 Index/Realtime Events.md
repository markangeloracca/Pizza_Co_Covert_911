---
tags: [socket-event]
type: index
ecosystem: "[[Pizza Ecosystem]]"
injects:
  - "[[socket-incident-created]]"
  - "[[socket-incident-updated]]"
  - "[[socket-incident-location-updated]]"
  - "[[socket-responder-updated]]"
  - "[[socket-dispatch-assigned]]"
  - "[[socket-dispatch-status-changed]]"
  - "[[sse-dispatch-assigned]]"
  - "[[sse-dispatch-updated]]"
  - "[[sse-dispatch-revoked]]"
generated: true
---

**Responsibility:**
Index of the Socket.IO events (command center -> dashboard) and SSE events (responder service -> responder app).

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[socket-incident-created]], [[socket-incident-updated]], [[socket-incident-location-updated]], [[socket-responder-updated]], [[socket-dispatch-assigned]], [[socket-dispatch-status-changed]], [[sse-dispatch-assigned]], [[sse-dispatch-updated]], [[sse-dispatch-revoked]]

```dataview
TABLE transport, wire_name AS Event, emitters, listeners
FROM "events/realtime"
SORT transport, file.name
```
