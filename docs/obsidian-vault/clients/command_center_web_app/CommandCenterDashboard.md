---
tags: [client]
type: component
ecosystem: "[[Command Center Web App]]"
service: "[[Command Center Web App]]"
source: "command_center_web_app/src/components/dashboard/CommandCenterDashboard.tsx"
injects:
  - "[[useCommandCenterSocket]]"
  - "[[useResponderRoutes]]"
  - "[[DispatchMap (Command Center Web App)]]"
  - "[[IncidentQueuePanel]]"
  - "[[IncidentDialog]]"
  - "[[IncidentArchiveDialog]]"
  - "[[ResponderFleetDrawer]]"
generated: true
---

**Responsibility:**
Top-level dashboard layout wiring the queue, map, fleet drawer, incident dialog and archive dialog.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[useCommandCenterSocket]], [[useResponderRoutes]], [[DispatchMap (Command Center Web App)]], [[IncidentQueuePanel]], [[IncidentDialog]], [[IncidentArchiveDialog]], [[ResponderFleetDrawer]]
- Source: `command_center_web_app/src/components/dashboard/CommandCenterDashboard.tsx`
