---
tags: [controller]
type: rest-controller
ecosystem: "[[Responder Service]]"
service: "[[Responder Service]]"
source: "responder_service/src/main/java/com/pizzaco/responder/controller/ResponderArchiveController.java"
routes:
  - "GET /api/v1/responders/archive"
  - "GET /api/v1/responders/archive/{incidentId}"
  - "GET /api/v1/responders/archive/shifts"
  - "GET /api/v1/responders/archive/shifts/{shiftId}"
injects:
  - "[[ResponderArchiveOperations]]"
generated: true
---

**Responsibility:**
REST controller for the investigation archive: resolved incidents and shift reports with their full responder action log. Needs the shared investigation password in X-Archive-Password on top of ROLE_RESPONDER.

**Network & Events:**
- **Routes:** GET /api/v1/responders/archive; GET /api/v1/responders/archive/{incidentId}; GET /api/v1/responders/archive/shifts; GET /api/v1/responders/archive/shifts/{shiftId} -> Routed via [[Spring API Gateway]]
- **Security:** Requires ROLE_RESPONDER (checked at the gateway); identity arrives as X-User-* headers -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderArchiveOperations]]
- Source: `responder_service/src/main/java/com/pizzaco/responder/controller/ResponderArchiveController.java`
