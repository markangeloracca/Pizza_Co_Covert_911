---
tags: [service]
type: component
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/messaging/ResponderNotificationHub.java"
emits:
  - "[[sse-dispatch-assigned]]"
  - "[[sse-dispatch-updated]]"
  - "[[sse-dispatch-revoked]]"
implements:
  - "[[ResponderDispatchNotifier]]"
generated: true
---

**Responsibility:**
Holds SSE connections per responder. Sends a snapshot on connect, then each change; keep-alive every 10 s and stream recycle every 30 min.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Emits [[sse-dispatch-assigned]], [[sse-dispatch-updated]], [[sse-dispatch-revoked]]

**Data & Dependencies:**
- Uses: None
- Injects: None
- Implements: [[ResponderDispatchNotifier]]
- Source: `responder_service/src/main/java/com/pizzaco/responder/messaging/ResponderNotificationHub.java`
