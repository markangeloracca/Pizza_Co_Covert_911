---
tags: [gateway]
type: gateway
ecosystem: "[[Pizza Ecosystem]]"
source: "eureka-server/"
port: "8761"
generated: true
---

**Responsibility:**
Netflix Eureka discovery server (port 8761). The gateway and every microservice register here so the gateway can resolve service names.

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
- Source: `eureka-server/`

## Members

- **application:** [[EurekaServerApplication]]

```dataview
TABLE type, routes, produces, consumes, injects
FROM "platform/eureka-server"
WHERE file.name != this.file.name
SORT type, file.name
```
