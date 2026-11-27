---
tags: [client]
type: screen
ecosystem: "[[Responder Web App]]"
service: "[[Responder Web App]]"
source: "responder_web_app/src/pages/ResponderDashboard.tsx"
injects:
  - "[[useDispatchFeed]]"
  - "[[usePresence]]"
  - "[[ResponderApiClient]]"
generated: true
---

**Responsibility:**
Main responder page: duty panel, dispatch cards, history, alerts and status reporting, including the mid-call transfer request and the "Issue resolved — I'm ready" action that clears it.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[useDispatchFeed]], [[usePresence]], [[ResponderApiClient]]
- Source: `responder_web_app/src/pages/ResponderDashboard.tsx`
