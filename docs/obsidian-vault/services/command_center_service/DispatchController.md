---
tags: [controller]
type: rest-controller
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/controller/DispatchController.java"
routes:
  - "GET /api/v1/dispatch/incidents"
  - "GET /api/v1/dispatch/incidents/{incidentId}"
  - "POST /api/v1/dispatch/incidents/{incidentId}/assign"
  - "PATCH /api/v1/dispatch/incidents/{incidentId}/triage"
  - "POST /api/v1/dispatch/incidents/simulate"
  - "POST /api/v1/dispatch/responders/presence"
  - "GET /api/v1/dispatch/responders"
  - "GET /api/v1/dispatch/assignments"
injects:
  - "[[DispatchOperations]]"
generated: true
---

**Responsibility:**
REST controller for the dispatcher dashboard: list and inspect incidents, assign manually, override triage, simulate an incident, register responder presence, list responders and assignments.

**Network & Events:**
- **Routes:** GET /api/v1/dispatch/incidents; GET /api/v1/dispatch/incidents/{incidentId}; POST /api/v1/dispatch/incidents/{incidentId}/assign; PATCH /api/v1/dispatch/incidents/{incidentId}/triage; POST /api/v1/dispatch/incidents/simulate; POST /api/v1/dispatch/responders/presence; GET /api/v1/dispatch/responders; GET /api/v1/dispatch/assignments -> Routed via [[Spring API Gateway]]
- **Security:** Open at the gateway: no role rule yet (see Known gaps in CLAUDE.md) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[DispatchOperations]]
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/controller/DispatchController.java`
