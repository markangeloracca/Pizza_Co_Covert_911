---
tags: [kafka-topic]
type: broker
ecosystem: "[[Pizza Ecosystem]]"
source: "infra/docker-compose.yml"
generated: true
---

**Responsibility:**
Apache Kafka in KRaft mode (infra/docker-compose.yml; topics created by kafka-init). All service-to-service communication goes through its topics. See [[Kafka Topics]].

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Source: `infra/docker-compose.yml`
