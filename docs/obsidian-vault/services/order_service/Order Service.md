---
tags: [microservice]
type: microservice
ecosystem: "[[Pizza Ecosystem]]"
source: "order_service/"
routes:
  - "GET /api/v1/menu"
  - "POST /api/v1/order"
  - "GET /api/v1/order-status"
  - "GET /api/v1/orders"
  - "POST /api/v1/order/{orderId}/modify"
  - "POST /api/v1/order/{orderId}/cancel"
produces:
  - "[[topic-orders-placed]]"
consumes:
  - "[[topic-dispatches-assigned]]"
  - "[[topic-dispatches-status-changed]]"
uses:
  - "[[order_db]]"
port: "8082"
generated: true
---

**Responsibility:**
Customer-facing pizza store backend (port 8082). Serves the menu, saves orders with idempotency, publishes them to Kafka, and turns dispatch progress into neutral pizza order statuses.

**Network & Events:**
- **Routes:** GET /api/v1/menu; POST /api/v1/order; GET /api/v1/order-status; GET /api/v1/orders; POST /api/v1/order/{orderId}/modify; POST /api/v1/order/{orderId}/cancel -> Routed via [[Spring API Gateway]]
- **Security:** Open at the gateway: no role rule yet (see Known gaps in CLAUDE.md) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: [[topic-orders-placed]]
  - Consumes: [[topic-dispatches-assigned]], [[topic-dispatches-status-changed]]
- **Websockets:** None

**Data & Dependencies:**
- Uses: [[order_db]]
- Injects: None
- Source: `order_service/`

## Members

- **application:** [[OrderServiceApplication]]
- **config:** [[KafkaConfig (Order Service)]], [[OpenApiConfig (Order Service)]]
- **enum:** [[CustomerOrderStatus]]
- **exception-handler:** [[PizzaStoreExceptionHandler]]
- **interface:** [[CovertOrderStatusUpdater]], [[CustomerOrderOperations]], [[MenuCatalogOperations]], [[OrderEventPublisher]]
- **kafka-consumer:** [[DispatchProgressConsumer]]
- **kafka-producer:** [[OrderKafkaProducer]]
- **model:** [[DispatchEvents]], [[MenuCatalogResponse]], [[OrderDtos]], [[OrderPlacedEvent (Order Service)]]
- **repository:** [[OrderRepository]]
- **rest-controller:** [[MenuController]], [[OrderController]]
- **service:** [[CovertOrderTracker]], [[MenuService]], [[OrderService]]

```dataview
TABLE type, routes, produces, consumes, injects
FROM "services/order_service"
WHERE file.name != this.file.name
SORT type, file.name
```
