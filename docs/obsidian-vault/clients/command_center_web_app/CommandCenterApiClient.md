---
tags: [client]
type: api-client
ecosystem: "[[Command Center Web App]]"
service: "[[Command Center Web App]]"
source: "command_center_web_app/src/services/api.ts"
routes:
  - "GET /api/v1/dispatch/incidents"
  - "GET /api/v1/dispatch/responders"
  - "GET /api/v1/dispatch/assignments"
  - "POST /api/v1/dispatch/incidents/{id}/assign"
  - "PATCH /api/v1/dispatch/incidents/{id}/triage"
  - "POST /api/v1/dispatch/incidents/simulate"
  - "POST /api/v1/dispatch/responders/presence"
injects:
  - "[[CommandCenterAuth]]"
  - "[[DispatchController]]"
generated: true
---

**Responsibility:**
REST client for incidents, responders, assignments, manual assign, triage override, simulation and presence. A refused manual assign (HTTP 409) is raised as RequestRefusedError so the dashboard never fakes it. Also exports the Haversine helper.

**Network & Events:**
- **Routes:** GET /api/v1/dispatch/incidents; GET /api/v1/dispatch/responders; GET /api/v1/dispatch/assignments; POST /api/v1/dispatch/incidents/{id}/assign; PATCH /api/v1/dispatch/incidents/{id}/triage; POST /api/v1/dispatch/incidents/simulate; POST /api/v1/dispatch/responders/presence -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client command-center-web (ROLE_DISPATCHER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[CommandCenterAuth]], [[DispatchController]]
- Source: `command_center_web_app/src/services/api.ts`
