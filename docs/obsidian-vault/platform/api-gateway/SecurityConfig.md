---
tags: [gateway]
type: config
ecosystem: "[[Spring API Gateway]]"
service: "[[Spring API Gateway]]"
source: "api-gateway/src/main/java/com/pizzaco/apigateway/config/SecurityConfig.java"
injects:
  - "[[Keycloak IAM]]"
generated: true
---

**Responsibility:**
WebFlux security chain. Validates the Keycloak JWT signature and issuer (SameNetworkRealmIssuerValidator), maps realm roles to authorities (KeycloakRealmRoleConverter), and returns neutral pizza-store wording on 401/403.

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
- Source: `api-gateway/src/main/java/com/pizzaco/apigateway/config/SecurityConfig.java`
