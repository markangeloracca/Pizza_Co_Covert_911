# Command Center Service (`command_center_service`)

Incident lifecycle, triage, and responder dispatch microservice for Pizza Co. Consumes `incidents.decoded` (group `command-center-dispatch-group`), `responders.presence-updated`, and `dispatches.status-changed`, and publishes responder assignments to `dispatches.assigned` (with dead-letter routing to `incidents.decoded.dlq`). Runs on port `8084`.

## Tech Stack

- **Java:** 17
- **Spring Boot:** 3.4.3
- **Dependencies:** Spring Web, Spring for Apache Kafka, Spring Boot Actuator

## Getting Started

```bash
cd command_center_service
./mvnw spring-boot:run -Dspring-boot.run.profiles=local
```

Run tests:

```bash
cd command_center_service
./mvnw test
```
