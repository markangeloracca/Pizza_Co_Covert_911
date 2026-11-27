---
tags: [client]
type: hook
ecosystem: "[[Command Center Web App]]"
service: "[[Command Center Web App]]"
source: "command_center_web_app/src/hooks/useCommandCenterSocket.ts"
routes:
  - "/socket.io"
listens:
  - "[[socket-incident-created]]"
  - "[[socket-incident-updated]]"
  - "[[socket-incident-location-updated]]"
  - "[[socket-responder-updated]]"
  - "[[socket-dispatch-assigned (Command Center Service)]]"
  - "[[socket-dispatch-status-changed]]"
injects:
  - "[[CommandCenterApiClient]]"
  - "[[CommandCenterAuth]]"
  - "[[SocketIoController]]"
generated: true
---

**Responsibility:**
Hook that connects socket.io-client through the gateway and keeps incidents, responders and assignments in sync.

**Network & Events:**
- **Routes:** /socket.io -> Routed via [[Spring API Gateway]]
- **Security:** Signs in with Keycloak client command-center-web (ROLE_DISPATCHER) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** Listens for [[socket-incident-created]], [[socket-incident-updated]], [[socket-incident-location-updated]], [[socket-responder-updated]], [[socket-dispatch-assigned (Command Center Service)]], [[socket-dispatch-status-changed]]

**Data & Dependencies:**
- Uses: None
- Injects: [[CommandCenterApiClient]], [[CommandCenterAuth]], [[SocketIoController]]
- Source: `command_center_web_app/src/hooks/useCommandCenterSocket.ts`
