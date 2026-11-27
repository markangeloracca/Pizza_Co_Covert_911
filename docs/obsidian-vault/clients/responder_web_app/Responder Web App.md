---
tags: [client]
type: client-app
ecosystem: "[[Pizza Ecosystem]]"
source: "responder_web_app/"
routes:
  - "POST /realms/pizza-co/protocol/openid-connect/token"
  - "POST /api/v1/responders/session/login"
  - "POST /api/v1/responders/session/logout"
  - "POST /api/v1/responders/presence"
  - "GET /api/v1/responders/dispatches"
  - "POST /api/v1/responders/dispatches/{id}/accept"
  - "POST /api/v1/responders/dispatches/{id}/decline"
  - "PATCH /api/v1/responders/dispatches/{id}/status"
  - "GET /api/v1/responders/archive"
  - "GET /api/v1/responders/archive/{incidentId}"
  - "GET /api/v1/responders/archive/shifts"
  - "GET /api/v1/responders/archive/shifts/{shiftId}"
listens:
  - "[[socket-dispatch-assigned (Responder Service)]]"
  - "[[socket-dispatch-updated]]"
  - "[[socket-dispatch-revoked]]"
injects:
  - "[[ResponderAuth]]"
  - "[[ResponderApiClient]]"
  - "[[dispatchStream]]"
  - "[[useDispatchFeed]]"
  - "[[usePresence]]"
  - "[[ResponderDashboard]]"
  - "[[ResponderArchiveClient]]"
  - "[[ArchivePage]]"
  - "[[LoginPage]]"
generated: true
---

**Responsibility:**
React 19 + Vite app for field responders: duty toggle and GPS reporting, live dispatch inbox with alarm, map navigation and status reporting.

**Network & Events:**
- **Routes:** POST /realms/pizza-co/protocol/openid-connect/token; POST /api/v1/responders/session/login; POST /api/v1/responders/session/logout; POST /api/v1/responders/presence; GET /api/v1/responders/dispatches; POST /api/v1/responders/dispatches/{id}/accept; POST /api/v1/responders/dispatches/{id}/decline; PATCH /api/v1/responders/dispatches/{id}/status; GET /api/v1/responders/archive; GET /api/v1/responders/archive/{incidentId}; GET /api/v1/responders/archive/shifts; GET /api/v1/responders/archive/shifts/{shiftId} -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client responder-app (ROLE_RESPONDER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Listens for [[socket-dispatch-assigned (Responder Service)]], [[socket-dispatch-updated]], [[socket-dispatch-revoked]]

**Data & Dependencies:**
- Uses: None
- Injects: [[ResponderAuth]], [[ResponderApiClient]], [[dispatchStream]], [[useDispatchFeed]], [[usePresence]], [[ResponderDashboard]], [[ResponderArchiveClient]], [[ArchivePage]], [[LoginPage]]
- Source: `responder_web_app/`
