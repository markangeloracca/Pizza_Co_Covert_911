# Eureka Server (`eureka-server`)

Service discovery registry built with **Spring Boot 3.4.3** and **Spring Cloud Netflix Eureka Server (2024.0.0)** targeting **Java 17**. Runs in standalone mode on port `8761`.

## Tech Stack

- **Java:** 17
- **Spring Boot:** 3.4.3
- **Spring Cloud:** 2024.0.0 (`spring-cloud-starter-netflix-eureka-server`)
- **Actuator:** Health & info endpoints (`/actuator/health`)

## Getting Started

```bash
cd eureka-server
./mvnw spring-boot:run
```

Dashboard URL: `http://localhost:8761`

Run tests:

```bash
cd eureka-server
./mvnw test
```
