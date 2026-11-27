---
tags: [client]
type: hook
ecosystem: "[[Responder Web App]]"
service: "[[Responder Web App]]"
source: "responder_web_app/src/hooks/usePresence.ts"
injects:
  - "[[ResponderApiClient]]"
generated: true
---

**Responsibility:**
Hook that reports duty status and GPS to the backend: on change, on movement, and as a 15 s heartbeat while on duty. The command center treats a unit whose heartbeats stop as off duty.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderApiClient]]
- Source: `responder_web_app/src/hooks/usePresence.ts`
