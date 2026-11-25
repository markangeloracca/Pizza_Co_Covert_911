---
tags: [microservice]
type: microservice
ecosystem: "[[Pizza Ecosystem]]"
source: "order_incident_adapter_service/"
routes:
  - "GET /api/v1/adapter/codebook"
  - "POST /api/v1/adapter/decode-preview"
produces:
  - "[[topic-orders-placed-dlq]]"
  - "[[topic-incidents-decoded]]"
consumes:
  - "[[topic-orders-placed]]"
port: "8083"
generated: true
---

**Responsibility:**
Decoding service (port 8083), the single source of truth for the covert code. Reads placed orders, decodes pizza, size, crust and add-ons into an incident, checks cancellation PINs, and publishes decoded incidents. See [[Covert Code]].

**Network & Events:**
- **Routes:** GET /api/v1/adapter/codebook; POST /api/v1/adapter/decode-preview -> Routed via [[Spring API Gateway]]
- **Security:** Open at the gateway: no role rule yet (see Known gaps in CLAUDE.md) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: [[topic-orders-placed-dlq]], [[topic-incidents-decoded]]
  - Consumes: [[topic-orders-placed]]
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Source: `order_incident_adapter_service/`

## Members

- **application:** [[OrderIncidentAdapterApplication]]
- **component:** [[InMemorySafePinVerifier]]
- **config:** [[OpenApiConfig (Order Incident Adapter Service)]]
- **enum:** [[IncidentCategory (Order Incident Adapter Service)]], [[IncidentStatus (Order Incident Adapter Service)]], [[PriorityLevel (Order Incident Adapter Service)]], [[SuspectStatus (Order Incident Adapter Service)]]
- **interface:** [[DecodedIncidentPublisher]], [[IncidentDecoder]], [[SafePinVerifier]]
- **kafka-consumer:** [[OrderPlacedConsumer]]
- **kafka-producer:** [[KafkaConfig (Order Incident Adapter Service)]], [[KafkaDecodedIncidentPublisher]]
- **model:** [[IncidentDecodedEvent]], [[OrderPlacedEvent (Order Incident Adapter Service)]]
- **rest-controller:** [[AdapterController]]
- **service:** [[CovertIncidentDecoderService]]

```dataview
TABLE type, routes, produces, consumes, injects
FROM "services/order_incident_adapter_service"
WHERE file.name != this.file.name
SORT type, file.name
```
