---
tags: [client]
type: hook
ecosystem: "[[Responder Web App]]"
service: "[[Responder Web App]]"
source: "responder_web_app/src/hooks/useDispatchFeed.ts"
listens:
  - "[[socket-dispatch-assigned (Responder Service)]]"
  - "[[socket-dispatch-updated]]"
  - "[[socket-dispatch-revoked]]"
injects:
  - "[[dispatchStream]]"
  - "[[ResponderApiClient]]"
generated: true
---

**Responsibility:**
Hook that keeps the dispatch list in sync from the stream, replaces it on each snapshot and raises new and revoked callbacks.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Listens for [[socket-dispatch-assigned (Responder Service)]], [[socket-dispatch-updated]], [[socket-dispatch-revoked]]

**Data & Dependencies:**
- Uses: None
- Injects: [[dispatchStream]], [[ResponderApiClient]]
- Source: `responder_web_app/src/hooks/useDispatchFeed.ts`
