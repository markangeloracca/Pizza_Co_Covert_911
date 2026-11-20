---
tags: [client]
type: hook
ecosystem: "[[Order App]]"
service: "[[Order App]]"
source: "order_app/src/hooks/use-live-order-location.ts"
injects:
  - "[[HttpLiveLocationService]]"
generated: true
---

**Responsibility:**
Hook that shares the device location for the active order while the user is signed in.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[HttpLiveLocationService]]
- Source: `order_app/src/hooks/use-live-order-location.ts`
