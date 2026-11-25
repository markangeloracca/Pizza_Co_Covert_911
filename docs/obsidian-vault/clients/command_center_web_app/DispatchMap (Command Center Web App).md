---
tags: [client]
type: component
ecosystem: "[[Command Center Web App]]"
service: "[[Command Center Web App]]"
source: "command_center_web_app/src/components/map/DispatchMap.tsx"
injects:
  - "[[useResponderRoutes]]"
generated: true
---

**Responsibility:**
MapLibre tactical map of incidents, caller breadcrumbs, responders and routes.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[useResponderRoutes]]
- Source: `command_center_web_app/src/components/map/DispatchMap.tsx`
