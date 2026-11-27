---
tags: [socket-event]
type: index
ecosystem: "[[Pizza Ecosystem]]"
injects:
  - "[[socket-incident-created]]"
  - "[[socket-incident-updated]]"
  - "[[socket-incident-location-updated]]"
  - "[[socket-responder-updated]]"
  - "[[socket-dispatch-assigned (Command Center Service)]]"
  - "[[socket-dispatch-status-changed]]"
  - "[[socket-dispatch-assigned (Responder Service)]]"
  - "[[socket-dispatch-updated]]"
  - "[[socket-dispatch-revoked]]"
generated: true
---

**Responsibility:**
Index of the Socket.IO events: command center -> dispatcher dashboard on /socket.io, and responder service -> responder app on /api/v1/responders/socket.io.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[socket-incident-created]], [[socket-incident-updated]], [[socket-incident-location-updated]], [[socket-responder-updated]], [[socket-dispatch-assigned (Command Center Service)]], [[socket-dispatch-status-changed]], [[socket-dispatch-assigned (Responder Service)]], [[socket-dispatch-updated]], [[socket-dispatch-revoked]]

```dataview
TABLE transport, wire_name AS Event, emitters, listeners
FROM "events/realtime"
SORT transport, file.name
```
