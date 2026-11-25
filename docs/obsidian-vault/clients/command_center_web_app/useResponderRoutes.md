---
tags: [client]
type: hook
ecosystem: "[[Command Center Web App]]"
service: "[[Command Center Web App]]"
source: "command_center_web_app/src/hooks/useResponderRoutes.ts"
injects:
  - "[[CommandCenterApiClient]]"
generated: true
---

**Responsibility:**
Hook that fetches driving routes from responders to their incidents from an external routing service and computes distances.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[CommandCenterApiClient]]
- Source: `command_center_web_app/src/hooks/useResponderRoutes.ts`
