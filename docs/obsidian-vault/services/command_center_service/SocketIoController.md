---
tags: [controller]
type: rest-controller
ecosystem: "[[Command Center Service]]"
service: "[[Command Center Service]]"
source: "command_center_service/src/main/java/com/pizzaco/commandcenter/controller/SocketIoController.java"
routes:
  - "GET /socket.io"
  - "POST /socket.io"
injects:
  - "[[SocketIoRealtimeBroadcaster]]"
generated: true
---

**Responsibility:**
Serves the Engine.IO v4 long-polling transport (GET/POST /socket.io) and hands requests to [[SocketIoRealtimeBroadcaster]].

**Network & Events:**
- **Routes:** GET /socket.io; POST /socket.io -> Routed via [[Spring API Gateway]]
- **Security:** permitAll at the gateway -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Transport (Engine.IO long-polling) for every command center Socket.IO event

**Data & Dependencies:**
- Uses: None
- Injects: [[SocketIoRealtimeBroadcaster]]
- Source: `command_center_service/src/main/java/com/pizzaco/commandcenter/controller/SocketIoController.java`
