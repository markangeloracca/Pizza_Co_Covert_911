---
tags: [client]
type: config
ecosystem: "[[Order App]]"
service: "[[Order App]]"
source: "order_app/src/config/env.ts"
generated: true
---

**Responsibility:**
Runtime configuration from EXPO_PUBLIC_* variables. In development, a localhost API or Keycloak URL is pointed at the host Metro was reached on, so the same .env works on a simulator, a physical phone and the Android emulator.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Source: `order_app/src/config/env.ts`
