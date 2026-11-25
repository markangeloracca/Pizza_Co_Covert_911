---
tags: [client]
type: hook
ecosystem: "[[Responder Web App]]"
service: "[[Responder Web App]]"
source: "responder_web_app/src/hooks/useDispatchFeed.ts"
listens:
  - "[[sse-dispatch-assigned]]"
  - "[[sse-dispatch-updated]]"
  - "[[sse-dispatch-revoked]]"
injects:
  - "[[dispatchStream]]"
  - "[[ResponderApiClient]]"
generated: true
---

**Responsibility:**
Hook that keeps the dispatch list in sync from the stream, refetches on reconnect and raises new and revoked callbacks.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Listens for [[sse-dispatch-assigned]], [[sse-dispatch-updated]], [[sse-dispatch-revoked]]

**Data & Dependencies:**
- Uses: None
- Injects: [[dispatchStream]], [[ResponderApiClient]]
- Source: `responder_web_app/src/hooks/useDispatchFeed.ts`
