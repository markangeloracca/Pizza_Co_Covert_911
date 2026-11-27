---
tags: [client]
type: screen
ecosystem: "[[Responder Web App]]"
service: "[[Responder Web App]]"
source: "responder_web_app/src/pages/ArchivePage.tsx"
injects:
  - "[[ResponderArchiveClient]]"
generated: true
---

**Responsibility:**
Investigation archive screen: unlock with the investigation password, then browse resolved incidents and shift reports.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderArchiveClient]]
- Source: `responder_web_app/src/pages/ArchivePage.tsx`
