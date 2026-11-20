---
tags: [gateway]
type: gateway
ecosystem: "[[Pizza Ecosystem]]"
source: "api-gateway/"
routes:
  - "`/realms,/realms/**` -> Keycloak IAM"
  - "`/api/v1/order,/api/v1/order/**,/api/v1/orders,/api/v1/orders/**,/api/v1/order-status,/api/v1/menu,/api/v1/menu/**` -> Order Service"
  - "`/api/v1/adapter,/api/v1/adapter/**` -> Order Incident Adapter Service"
  - "`/api/v1/dispatch,/api/v1/dispatch/**,/socket.io,/socket.io/**` -> Command Center Service"
  - "`/api/v1/responders,/api/v1/responders/**` -> Responder Service"
  - "`/api/v1/locations,/api/v1/locations/**` -> Live Location Service"
injects:
  - "[[Eureka Server]]"
  - "[[Keycloak IAM]]"
port: "8080"
generated: true
---

**Responsibility:**
Spring Cloud Gateway (port 8080), the single entry point for all three clients. It validates Keycloak JWTs, applies role rules, removes spoofed identity headers and forwards verified claims to the microservices as X-User-* headers.

**Network & Events:**
- **Routes:** `/realms,/realms/**` -> [[Keycloak IAM]]; `/api/v1/order,/api/v1/order/**,/api/v1/orders,/api/v1/orders/**,/api/v1/order-status,/api/v1/menu,/api/v1/menu/**` -> [[Order Service]]; `/api/v1/adapter,/api/v1/adapter/**` -> [[Order Incident Adapter Service]]; `/api/v1/dispatch,/api/v1/dispatch/**,/socket.io,/socket.io/**` -> [[Command Center Service]]; `/api/v1/responders,/api/v1/responders/**` -> [[Responder Service]]; `/api/v1/locations,/api/v1/locations/**` -> [[Live Location Service]] -> Routed via [[Spring API Gateway]]
- **Security:** JWT resource server for realm pizza-co. /api/v1/responders need ROLE_RESPONDER; permitAll: /actuator, /realms, /socket.io; everything else open -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[Eureka Server]], [[Keycloak IAM]]
- Source: `api-gateway/`

## Members

- **application:** [[ApiGatewayApplication]]
- **config:** [[JwtIdentityHeaderFilter]], [[SecurityConfig]]

```dataview
TABLE type, routes, produces, consumes, injects
FROM "platform/api-gateway"
WHERE file.name != this.file.name
SORT type, file.name
```
