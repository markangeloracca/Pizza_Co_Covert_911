---
tags: [service]
type: component
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/messaging/ResponderSocketIoBroadcaster.java"
emits:
  - "[[socket-dispatch-assigned (Responder Service)]]"
  - "[[socket-dispatch-updated]]"
  - "[[socket-dispatch-revoked]]"
implements:
  - "[[ResponderDispatchNotifier]]"
generated: true
---

**Responsibility:**
Hand-written Engine.IO v4 / Socket.IO v4 server over HTTP long-polling for responder devices. Each session is bound to the responder id it was opened for. Sends a snapshot on connect, then each dispatch change; pings every 15 s, idle sessions expire after 2 min.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Emits [[socket-dispatch-assigned (Responder Service)]], [[socket-dispatch-updated]], [[socket-dispatch-revoked]]

**Data & Dependencies:**
- Uses: None
- Injects: None
- Implements: [[ResponderDispatchNotifier]]
- Source: `responder_service/src/main/java/com/pizzaco/responder/messaging/ResponderSocketIoBroadcaster.java`
