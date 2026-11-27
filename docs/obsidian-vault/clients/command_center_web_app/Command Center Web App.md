---
tags: [client]
type: client-app
ecosystem: "[[Pizza Ecosystem]]"
source: "command_center_web_app/"
routes:
  - "POST /realms/pizza-co/protocol/openid-connect/token"
  - "GET /api/v1/dispatch/incidents"
  - "GET /api/v1/dispatch/responders"
  - "GET /api/v1/dispatch/assignments"
  - "POST /api/v1/dispatch/incidents/{id}/assign"
  - "PATCH /api/v1/dispatch/incidents/{id}/triage"
  - "POST /api/v1/dispatch/incidents/simulate"
  - "POST /api/v1/dispatch/responders/presence"
  - "/socket.io"
listens:
  - "[[socket-incident-created]]"
  - "[[socket-incident-updated]]"
  - "[[socket-incident-location-updated]]"
  - "[[socket-responder-updated]]"
  - "[[socket-dispatch-assigned (Command Center Service)]]"
  - "[[socket-dispatch-status-changed]]"
injects:
  - "[[CommandCenterAuth]]"
  - "[[CommandCenterApiClient]]"
  - "[[useCommandCenterSocket]]"
  - "[[CommandCenterDashboard]]"
  - "[[IncidentQueuePanel]]"
  - "[[IncidentDialog]]"
  - "[[IncidentArchiveDialog]]"
  - "[[ResponderFleetDrawer]]"
  - "[[DispatchMap (Command Center Web App)]]"
  - "[[useResponderRoutes]]"
generated: true
---

**Responsibility:**
React 19 + Vite dispatcher dashboard: live incident queue, tactical map, responder fleet and archive; operators assign, triage and simulate.

**Network & Events:**
- **Routes:** POST /realms/pizza-co/protocol/openid-connect/token; GET /api/v1/dispatch/incidents; GET /api/v1/dispatch/responders; GET /api/v1/dispatch/assignments; POST /api/v1/dispatch/incidents/{id}/assign; PATCH /api/v1/dispatch/incidents/{id}/triage; POST /api/v1/dispatch/incidents/simulate; POST /api/v1/dispatch/responders/presence; /socket.io -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client command-center-web (ROLE_DISPATCHER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Listens for [[socket-incident-created]], [[socket-incident-updated]], [[socket-incident-location-updated]], [[socket-responder-updated]], [[socket-dispatch-assigned (Command Center Service)]], [[socket-dispatch-status-changed]]

**Data & Dependencies:**
- Uses: None
- Injects: [[CommandCenterAuth]], [[CommandCenterApiClient]], [[useCommandCenterSocket]], [[CommandCenterDashboard]], [[IncidentQueuePanel]], [[IncidentDialog]], [[IncidentArchiveDialog]], [[ResponderFleetDrawer]], [[DispatchMap (Command Center Web App)]], [[useResponderRoutes]]
- Source: `command_center_web_app/`
