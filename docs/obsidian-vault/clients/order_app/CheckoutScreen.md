---
tags: [client]
type: screen
ecosystem: "[[Order App]]"
service: "[[Order App]]"
source: "order_app/src/app/checkout.tsx"
injects:
  - "[[HttpOrderService]]"
generated: true
---

**Responsibility:**
Checkout screen: delivery location picker, cart summary and order submission.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[HttpOrderService]]
- Source: `order_app/src/app/checkout.tsx`
