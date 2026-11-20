---
tags: [controller]
type: rest-controller
ecosystem: "[[Live Location Service]]"
service: "[[Live Location Service]]"
source: "live_location_service/src/main/java/com/pizzaco/livelocation/controller/LiveLocationController.java"
routes:
  - "POST /api/v1/locations/ping"
  - "GET /api/v1/locations/orders/{orderId}/latest"
injects:
  - "[[LiveLocationOperations]]"
generated: true
---

**Responsibility:**
REST controller for covert delivery coordinate pings and the latest location of an order.

**Network & Events:**
- **Routes:** POST /api/v1/locations/ping; GET /api/v1/locations/orders/{orderId}/latest -> Routed via [[Spring API Gateway]]
- **Security:** Open at the gateway: no role rule yet (see Known gaps in CLAUDE.md) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[LiveLocationOperations]]
- Source: `live_location_service/src/main/java/com/pizzaco/livelocation/controller/LiveLocationController.java`
