# Order-Incident Adapter Service (`order_incident_adapter_service`)

Anti-corruption layer and covert incident decoder service for Pizza Co. Consumes `orders.placed` (group `order-incident-adapter-group`), decodes covert order items into emergency incident fields, and publishes to `incidents.decoded` (with dead-letter routing to `orders.placed.dlq`). Runs on port `8083`.

## Tech Stack

- **Java:** 17
- **Spring Boot:** 3.4.3
- **Dependencies:** Spring Web, Spring for Apache Kafka, Spring Boot Actuator

## Getting Started

```bash
cd order_incident_adapter_service
./mvnw spring-boot:run
```

Run tests:

```bash
cd order_incident_adapter_service
./mvnw test
```
