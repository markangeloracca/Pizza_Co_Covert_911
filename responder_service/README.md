# Responder Service (`responder_service`)

Field responder backend for Pizza Co. and the counterpart of `responder_web_app`. Keeps each responder's dispatch inbox from `dispatches.assigned` (group `responder-service-dispatch-group`), pushes new dispatches to their devices over a live Server-Sent Events stream, and publishes duty presence to `responders.presence-updated` and dispatch progress to `dispatches.status-changed` for `command_center_service`. Runs on port `8086`; reached through `api-gateway` at `/api/v1/responders/**` with a Keycloak `ROLE_RESPONDER` token.

## Tech Stack

- **Java:** 17
- **Spring Boot:** 3.4.3
- **Dependencies:** Spring Web, Spring for Apache Kafka, Spring Boot Actuator, springdoc-openapi

## Getting Started

```bash
cd responder_service
./mvnw spring-boot:run
```

Swagger UI: `http://localhost:8086/swagger-ui.html`

Run tests:

```bash
cd responder_service
./mvnw test
```

Design, API contract, and verification steps: [`responder_service_implementation_plan.md`](../responder_service_implementation_plan.md).
