---
tags: [controller]
type: rest-controller
ecosystem: "[[Order Incident Adapter Service]]"
service: "[[Order Incident Adapter Service]]"
source: "order_incident_adapter_service/src/main/java/com/pizzaco/adapter/controller/AdapterController.java"
routes:
  - "GET /api/v1/adapter/codebook"
  - "POST /api/v1/adapter/decode-preview"
injects:
  - "[[IncidentDecoder]]"
generated: true
---

**Responsibility:**
REST controller exposing the covert codebook and a decode preview for an order payload.

**Network & Events:**
- **Routes:** GET /api/v1/adapter/codebook; POST /api/v1/adapter/decode-preview -> Routed via [[Spring API Gateway]]
- **Security:** Open at the gateway: no role rule yet (see Known gaps in CLAUDE.md) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[IncidentDecoder]]
- Source: `order_incident_adapter_service/src/main/java/com/pizzaco/adapter/controller/AdapterController.java`
