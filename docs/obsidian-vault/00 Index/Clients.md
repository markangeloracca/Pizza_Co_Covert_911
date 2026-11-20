---
tags: [client]
type: index
ecosystem: "[[Pizza Ecosystem]]"
injects:
  - "[[Order App]]"
  - "[[Command Center Web App]]"
  - "[[Responder Web App]]"
generated: true
---

**Responsibility:**
Index of the three frontends and their key modules.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[Order App]], [[Command Center Web App]], [[Responder Web App]]

```dataview
TABLE type, service AS App, routes, listens
FROM "clients"
SORT service, type
```
