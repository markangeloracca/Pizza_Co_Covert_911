---
tags: [microservice]
type: microservice
ecosystem: "[[Pizza Ecosystem]]"
source: "live_location_service/"
routes:
  - "POST /api/v1/locations/ping"
  - "GET /api/v1/locations/orders/{orderId}/latest"
produces:
  - "[[topic-callers-location-updated]]"
uses:
  - "[[live_location_db]]"
port: "8087"
generated: true
---

**Responsibility:**
Caller GPS service (port 8087). Accepts location pings from the order app while an order is active, stores the latest position and history, and publishes them for the command center.

**Network & Events:**
- **Routes:** POST /api/v1/locations/ping; GET /api/v1/locations/orders/{orderId}/latest -> Routed via [[Spring API Gateway]]
- **Security:** Open at the gateway: no role rule yet (see Known gaps in CLAUDE.md) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: [[topic-callers-location-updated]]
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: [[live_location_db]]
- Injects: None
- Source: `live_location_service/`

## Members

- **application:** [[LiveLocationServiceApplication]]
- **config:** [[OpenApiConfig (Live Location Service)]]
- **exception:** [[EventRelayException (Live Location Service)]]
- **exception-handler:** [[LiveLocationExceptionHandler]]
- **interface:** [[CallerLocationEventPublisher]], [[LiveLocationOperations]]
- **kafka-producer:** [[LiveLocationKafkaProducer]]
- **model:** [[LiveLocationModels]]
- **repository:** [[CallerLocationRepository]]
- **rest-controller:** [[LiveLocationController]]
- **service:** [[LiveLocationService]]

```dataview
TABLE type, routes, produces, consumes, injects
FROM "services/live_location_service"
WHERE file.name != this.file.name
SORT type, file.name
```
