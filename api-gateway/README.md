# API Gateway (`api-gateway`)

Reactive API Gateway built with **Spring Boot 3.4** and **Spring Cloud Gateway (2024.0.0)** targeting **Java 17**. Acts as the unified entry point on port `8080` routing client requests to the downstream services.

## Tech Stack

- **Java:** 17
- **Spring Boot:** 3.4.3
- **Spring Cloud:** 2024.0.0 (`spring-cloud-starter-gateway` on Netty / WebFlux)
- **Actuator:** Health & Gateway route inspection (`/actuator/health`, `/actuator/gateway/routes`)

## Pre-configured Routes

| Route ID | Path Predicates | Target URI (Default) |
| :--- | :--- | :--- |
| `auth-service` | `/api/v1/auth/**` | `${AUTH_SERVICE_URL:http://localhost:8081}` |
| `order-service` | `/api/v1/order`, `/api/v1/order/**`, `/api/v1/orders`, `/api/v1/orders/**`, `/api/v1/order-status`, `/api/v1/menu`, `/api/v1/menu/**` | `${ORDER_SERVICE_URL:http://localhost:8082}` |
| `command-center-service` | `/api/v1/dispatch/**` | `${COMMAND_CENTER_SERVICE_URL:http://localhost:8084}` |

## Getting Started

```bash
cd api-gateway
./mvnw spring-boot:run
```

Run tests:

```bash
cd api-gateway
./mvnw test
```

Inspect active gateway routes:

```bash
curl http://localhost:8080/actuator/gateway/routes
```
