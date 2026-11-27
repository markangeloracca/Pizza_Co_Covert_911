---
tags: [client]
type: api-client
ecosystem: "[[Responder Web App]]"
service: "[[Responder Web App]]"
source: "responder_web_app/src/services/archive.ts"
routes:
  - "GET /api/v1/responders/archive"
  - "GET /api/v1/responders/archive/{incidentId}"
  - "GET /api/v1/responders/archive/shifts"
  - "GET /api/v1/responders/archive/shifts/{shiftId}"
injects:
  - "[[ResponderAuth]]"
  - "[[ResponderArchiveController]]"
generated: true
---

**Responsibility:**
REST client for the password-gated investigation archive.

**Network & Events:**
- **Routes:** GET /api/v1/responders/archive; GET /api/v1/responders/archive/{incidentId}; GET /api/v1/responders/archive/shifts; GET /api/v1/responders/archive/shifts/{shiftId} -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client responder-app (ROLE_RESPONDER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderAuth]], [[ResponderArchiveController]]
- Source: `responder_web_app/src/services/archive.ts`
