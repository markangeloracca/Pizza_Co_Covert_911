---
tags: [microservice]
type: index
ecosystem: "[[Pizza Ecosystem]]"
injects:
  - "[[Spring API Gateway]]"
  - "[[Eureka Server]]"
  - "[[Order Service]]"
  - "[[Order Incident Adapter Service]]"
  - "[[Command Center Service]]"
  - "[[Responder Service]]"
  - "[[Live Location Service]]"
generated: true
---

**Responsibility:**
Index of the Spring Boot services and how many classes each has.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[Spring API Gateway]], [[Eureka Server]], [[Order Service]], [[Order Incident Adapter Service]], [[Command Center Service]], [[Responder Service]], [[Live Location Service]]

```dataview
TABLE length(rows) AS Classes, rows.file.link AS Notes
FROM "services" OR "platform/api-gateway" OR "platform/eureka-server"
WHERE service
GROUP BY service
```
