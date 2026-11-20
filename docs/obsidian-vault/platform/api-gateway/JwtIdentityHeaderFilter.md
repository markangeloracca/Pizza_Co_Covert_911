---
tags: [gateway]
type: config
ecosystem: "[[Spring API Gateway]]"
service: "[[Spring API Gateway]]"
source: "api-gateway/src/main/java/com/pizzaco/apigateway/config/JwtIdentityHeaderFilter.java"
injects:
  - "[[Keycloak IAM]]"
generated: true
---

**Responsibility:**
Global filter that removes client-sent identity headers and re-adds X-User-Id, X-User-Name, X-User-Phone, X-User-Address, X-Alt-Contact-* and X-Responder-Callsign from the verified token.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[Keycloak IAM]]
- Source: `api-gateway/src/main/java/com/pizzaco/apigateway/config/JwtIdentityHeaderFilter.java`
