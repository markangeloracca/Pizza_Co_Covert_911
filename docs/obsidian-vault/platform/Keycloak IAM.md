---
tags: [iam]
type: iam
ecosystem: "[[Pizza Ecosystem]]"
source: "infra/keycloak/provision-keycloak-users.sh"
routes:
  - "/realms/** (token, certs) proxied by the gateway; clients also call the token endpoint directly"
roles:
  - "ROLE_CUSTOMER"
  - "ROLE_DISPATCHER"
  - "ROLE_RESPONDER"
generated: true
---

**Responsibility:**
Keycloak realm `pizza-co` that issues OAuth2/OIDC tokens to every client and carries the profile claims the gateway forwards (phone, default address, alternate contact, unit callsign). Provisioned by infra/keycloak/provision-keycloak-users.sh.

**Network & Events:**
- **Routes:** /realms/** (token, certs) proxied by the gateway; clients also call the token endpoint directly -> Routed via [[Spring API Gateway]]
- **Security:** Roles: ROLE_CUSTOMER (Order App customer with access to order_service customer APIs); ROLE_DISPATCHER (Command Center operator with access to command_center_service incident & responder APIs); ROLE_RESPONDER (Field responder with access to dispatch accept/reject, status update, and presence APIs) -> Authenticated by [[Keycloak IAM]]
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: None
- Source: `infra/keycloak/provision-keycloak-users.sh`
