# Technical Implementation Plan: Keycloak IAM & Spring Cloud API Gateway Integration

## 1. Architecture Overview

This plan establishes **Keycloak** (running in Docker on port `8081`) as the centralized OpenID Connect (OIDC) / OAuth2 Identity and Access Management (IAM) provider for the Pizza Co. platform, integrated with **`api-gateway`** (Spring Cloud Gateway on port `8080`) acting as an OAuth2 Resource Server and policy enforcement point (PEP).

```
┌─────────────────────────┐       1. Authenticate (OIDC / Direct Grant / PKCE)
│ Clients                 │ ───────────────────────────────────────────────────┐
│ • order_app (Mobile)    │                                                    ▼
│ • command_center_web_app│                                         ┌────────────────────┐
│ • responder_web_app     │ <────────────────────────────────────── │ Keycloak (Docker)  │
└───────────┬─────────────┘       2. RS256 Access + Refresh JWT     │ Realm: pizza-co    │
            │                                                       │ Port: 8081         │
            │ 3. API Request + Authorization: Bearer <JWT>          └─────────▲──────────┘
            ▼                                                                 │
┌─────────────────────────────────────────────────────────────────┐           │ 4. Fetch & Cache
│ api-gateway (Spring Cloud Gateway + WebFlux Security, Port 8080)│ ──────────┘    Public Keys (JWKS)
│ • Validates JWT signature, issuer, expiration                   │
│ • Extracts Keycloak `realm_access.roles`                        │
│ • Enforces RBAC per route (CUSTOMER / DISPATCHER / RESPONDER)   │
│ • Injects verified identity headers (X-User-Id, X-User-Roles)   │
└──────────────────┬──────────────────────────────────┬───────────┘
                   │                                  │
     5a. Forward `/api/v1/order*`       5b. Forward `/api/v1/dispatch/**`
         & `/api/v1/responders/**`          (ROLE_DISPATCHER)
         (ROLE_CUSTOMER / ROLE_RESPONDER)             │
                   ▼                                  ▼
        ┌─────────────────────┐          ┌──────────────────────────┐
        │ order_service       │          │ command_center_service   │
        │ (Port 8082)         │          │ (Port 8084)              │
        └─────────────────────┘          └──────────────────────────┘
```

### Key Architectural Decisions

1. **Port Allocation:**
   - `api-gateway`: Host port **`8080`**
   - `keycloak`: Host port **`8081`** (maps to container port `8080`)
   - `order_service`: Host port **`8082`**
   - `order_incident_adapter_service`: Host port **`8083`**
   - `command_center_service`: Host port **`8084`**
   - `eureka-server`: Host port **`8761`**
   - `kafka-ui`: Host port **`8090`**
2. **Gateway-Level Authentication & RBAC:**
   - `api-gateway` validates every incoming Bearer JWT against Keycloak's JWKS endpoint (`http://localhost:8081/realms/pizza-co/protocol/openid-connect/certs`).
   - Requests without a valid token are rejected at the gateway edge (`401 Unauthorized`), and requests lacking the required role for a path pattern are rejected (`403 Forbidden`) before ever reaching downstream microservices.
3. **Covertness Preservation:**
   - Custom user attributes for `order_app` customers (phone, home address, alternate/emergency contact, safe/duress PIN metadata) use neutral claim names (`customer_phone`, `delivery_default_address`, `alt_contact_*`) so tokens inspected on a customer's device never reveal emergency terminology.

---

## 2. Provisioned Users, Roles & Credentials Table

All 12 required accounts are provisioned inside the **`pizza-co`** Keycloak realm across three functional roles:
- **`ROLE_CUSTOMER` (5 users):** Access `order_app` and `order_service` customer ordering APIs via `api-gateway`.
- **`ROLE_DISPATCHER` (2 users):** Access `command_center_web_app` and `command_center_service` incident triage, responder status, and dispatch monitoring APIs via `api-gateway`.
- **`ROLE_RESPONDER` (5 users):** Access `responder_web_app` APIs via `api-gateway` to report duty presence/GPS location, view assigned dispatches, accept or reject/decline dispatch requests, and update on-scene status.

> **Note:** All names, addresses, and phone numbers below are fictional test fixtures in compliance with repository privacy rules.

| # | Target Application | Username | Password | Full Name | Email | Assigned Realm Role | Profile / Tactical Attributes |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `order_app` | `customer1` | `PizzaCust1!2026` | Alice Mercer | `alice.mercer@example.com` | `ROLE_CUSTOMER` | Address: `101 Maple Ave NW, Calgary` \| Safe PIN: `2486` \| Duress PIN: `9999` |
| 2 | `order_app` | `customer2` | `PizzaCust2!2026` | Brian Vance | `brian.vance@example.com` | `ROLE_CUSTOMER` | Address: `204 Oak St SW, Calgary` \| Safe PIN: `1357` \| Duress PIN: `9999` |
| 3 | `order_app` | `customer3` | `PizzaCust3!2026` | Clara Sterling | `clara.sterling@example.com` | `ROLE_CUSTOMER` | Address: `312 Pine Cres NE, Calgary` \| Safe PIN: `7531` \| Duress PIN: `9999` |
| 4 | `order_app` | `customer4` | `PizzaCust4!2026` | David Kovic | `david.kovic@example.com` | `ROLE_CUSTOMER` | Address: `418 Cedar Blvd SE, Calgary` \| Safe PIN: `8642` \| Duress PIN: `9999` |
| 5 | `order_app` | `customer5` | `PizzaCust5!2026` | Elena Rostova | `elena.rostova@example.com` | `ROLE_CUSTOMER` | Address: `529 Birch Lane NW, Calgary` \| Safe PIN: `4321` \| Duress PIN: `9999` |
| 6 | `command_center_web_app` | `dispatcher1` | `CmdCenter1!2026` | Sarah Jenkins | `sarah.jenkins@pizzaco-ops.local` | `ROLE_DISPATCHER` | Desk: `CONSOLE-ALPHA-01` \| Shift: `DAY_PRIMARY` |
| 7 | `command_center_web_app` | `dispatcher2` | `CmdCenter2!2026` | Marcus Thorne | `marcus.thorne@pizzaco-ops.local` | `ROLE_DISPATCHER` | Desk: `CONSOLE-BRAVO-02` \| Shift: `NIGHT_PRIMARY` |
| 8 | `responder_web_app` | `responder1` | `Responder1!2026` | Officer Liam Chen | `liam.chen@pizzaco-resp.local` | `ROLE_RESPONDER` | Callsign: `UNIT-101` \| Specialization: `PATROL_FIRST_RESPONDER` |
| 9 | `responder_web_app` | `responder2` | `Responder2!2026` | Medic Priya Patel | `priya.patel@pizzaco-resp.local` | `ROLE_RESPONDER` | Callsign: `EMS-202` \| Specialization: `PARAMEDIC_ALS` |
| 10 | `responder_web_app` | `responder3` | `Responder3!2026` | Officer Noah Brooks | `noah.brooks@pizzaco-resp.local` | `ROLE_RESPONDER` | Callsign: `UNIT-103` \| Specialization: `TACTICAL_RESPONSE` |
| 11 | `responder_web_app` | `responder4` | `Responder4!2026` | Officer Maya Lin | `maya.lin@pizzaco-resp.local` | `ROLE_RESPONDER` | Callsign: `UNIT-104` \| Specialization: `DOMESTIC_INTERVENTION` |
| 12 | `responder_web_app` | `responder5` | `Responder5!2026` | Medic Carlos Diaz | `carlos.diaz@pizzaco-resp.local` | `ROLE_RESPONDER` | Callsign: `EMS-205` \| Specialization: `TRAUMA_EMS` |

---

## 3. API Gateway Route & RBAC Authorization Matrix

`api-gateway` enforces the following route-level permissions and routes requests to the appropriate downstream microservice:

| Gateway Path Pattern | HTTP Methods | Required Keycloak Role | Downstream Target Service | Capabilities Enabled |
| :--- | :--- | :--- | :--- | :--- |
| `/api/v1/menu`, `/api/v1/menu/**` | `GET` | `permitAll` (Public) | `order_service` (`:8082`) | Browse public pizza catalog (item IDs, sizes, crusts, add-ons). |
| `/api/v1/order` | `POST` | `ROLE_CUSTOMER` | `order_service` (`:8082`) | Place a new covert pizza order (`orders.placed`). |
| `/api/v1/order-status` | `GET` | `ROLE_CUSTOMER` | `order_service` (`:8082`) | Poll live pizza order progress (covert confirmation that help is en route). |
| `/api/v1/orders`, `/api/v1/orders/**` | `GET` | `ROLE_CUSTOMER` | `order_service` (`:8082`) | View customer's own order history. |
| `/api/v1/order/{orderId}/modify` | `POST`, `PUT`, `PATCH` | `ROLE_CUSTOMER` | `order_service` (`:8082`) | Modify active order (`addOns` / `instructions` → situation update). |
| `/api/v1/order/{orderId}/cancel` | `POST` | `ROLE_CUSTOMER` | `order_service` (`:8082`) | Request order cancellation with safe or duress PIN (`cancelCode`). |
| `/api/v1/dispatch/incidents/**` | `GET`, `POST`, `PUT`, `PATCH` | `ROLE_DISPATCHER` | `command_center_service` (`:8084`) | View decoded incidents, severity, coordinates, tactical flags, and triage/review queue. |
| `/api/v1/dispatch/responders/**` | `GET`, `POST`, `PATCH` | `ROLE_DISPATCHER` | `command_center_service` (`:8084`) | View available responders, duty status (`AVAILABLE`, `RESERVED`, `BUSY`, `OFF_DUTY`), and live GPS positions. |
| `/api/v1/dispatch/assignments/**`, `/api/v1/dispatch/**` | `GET`, `POST`, `PUT`, `PATCH` | `ROLE_DISPATCHER` | `command_center_service` (`:8084`) | Monitor active dispatches, responder status updates, and manual dispatch overrides. |
| `/api/v1/responders/presence` | `POST`, `PUT` | `ROLE_RESPONDER` | `responder_service` (`:8086`) | Toggle duty status (`AVAILABLE` / `OFF_DUTY`) and report live GPS location (`responders.presence-updated`). |
| `/api/v1/responders/dispatches` | `GET` | `ROLE_RESPONDER` | `responder_service` (`:8086`) | Receive assigned dispatch requests with incident context, priority, tactical flags, and victim location. |
| `/api/v1/responders/dispatches/{id}/accept` | `POST` | `ROLE_RESPONDER` | `responder_service` (`:8086`) | **Accept** a dispatch assignment (`dispatches.status-changed` → `ACCEPTED`). |
| `/api/v1/responders/dispatches/{id}/decline` | `POST` | `ROLE_RESPONDER` | `responder_service` (`:8086`) | **Reject/Decline** a dispatch assignment (`dispatches.status-changed` → `DECLINED`, triggering reassignment). |
| `/api/v1/responders/dispatches/{id}/status` | `POST`, `PATCH`, `PUT` | `ROLE_RESPONDER` | `responder_service` (`:8086`) | Advance responder progress through `EN_ROUTE`, `ON_SCENE`, and `RESOLVED`. |

---

## 4. Docker Deployment for Keycloak (`infra/docker-compose.yml`)

### 4.1 Database Initialization (`infra/postgres/init-db.sql`)

Ensure `infra/postgres/init-db.sql` creates a dedicated `keycloak_db` database alongside `order_db`:

```sql
-- One database per service. No shared tables.
CREATE DATABASE keycloak_db;
CREATE DATABASE auth_db;
CREATE DATABASE order_db;
```

### 4.2 Keycloak Service Definition in `infra/docker-compose.yml`

Add the `keycloak` service to `infra/docker-compose.yml` (and update `postgres` healthcheck to include `keycloak_db`):

```yaml
  keycloak:
    image: quay.io/keycloak/keycloak:26.0
    container_name: pizza-co-keycloak
    command: ["start-dev", "--http-port=8080"]
    depends_on:
      postgres:
        condition: service_healthy
    ports:
      # Exposed on host port 8081 so api-gateway can run on 8080
      - "${KEYCLOAK_PORT:-8081}:8080"
    environment:
      KC_DB: postgres
      KC_DB_URL: jdbc:postgresql://postgres:5432/keycloak_db
      KC_DB_USERNAME: pizzaco
      KC_DB_PASSWORD: pizzaco
      KC_BOOTSTRAP_ADMIN_USERNAME: ${KEYCLOAK_ADMIN:-admin}
      KC_BOOTSTRAP_ADMIN_PASSWORD: ${KEYCLOAK_ADMIN_PASSWORD:-admin}
      KC_HEALTH_ENABLED: "true"
      KC_METRICS_ENABLED: "true"
      KC_HOSTNAME: http://localhost:${KEYCLOAK_PORT:-8081}
      KC_HOSTNAME_STRICT: "false"
    healthcheck:
      test: ["CMD-SHELL", "exec 3<>/dev/tcp/127.0.0.1/9000; echo -e 'GET /health/ready HTTP/1.1\r\nhost: localhost\r\nConnection: close\r\n\r\n' >&3; grep -q '200 OK' <&3"]
      interval: 10s
      timeout: 5s
      retries: 15
      start_period: 25s
```

---

## 5. Automated Script to Provision Realm, Roles, Clients & All 12 Users

Save the following script as `infra/keycloak/provision-keycloak-users.sh` and make it executable (`chmod +x infra/keycloak/provision-keycloak-users.sh`).

It uses Keycloak's official `kcadm.sh` CLI inside the `pizza-co-keycloak` container (no external dependencies like `jq` required on the host) to idempotently create:
- The **`pizza-co`** realm
- Three OIDC clients: **`pizza-order-app`**, **`command-center-web`**, and **`responder-app`**
- Custom protocol mappers so customer profile attributes and responder callsigns are embedded directly inside the JWT access token claims
- Three realm roles: **`ROLE_CUSTOMER`**, **`ROLE_DISPATCHER`**, and **`ROLE_RESPONDER`**
- All **5 `order_app` users**, **2 `command_center_web_app` users**, and **5 `responder_web_app` users**

```bash
#!/usr/bin/env bash
set -euo pipefail

CONTAINER="${KEYCLOAK_CONTAINER:-pizza-co-keycloak}"
KC_INTERNAL_URL="http://localhost:8080"
KC_ADMIN_USER="${KEYCLOAK_ADMIN:-admin}"
KC_ADMIN_PASS="${KEYCLOAK_ADMIN_PASSWORD:-admin}"
REALM="pizza-co"
KCADM="/opt/keycloak/bin/kcadm.sh"

echo "==> Waiting for Keycloak container '${CONTAINER}' to be ready..."
until docker exec "${CONTAINER}" "${KCADM}" config credentials \
  --server "${KC_INTERNAL_URL}" \
  --realm master \
  --user "${KC_ADMIN_USER}" \
  --password "${KC_ADMIN_PASS}" > /dev/null 2>&1; do
  echo "    Keycloak not ready yet, retrying in 3s..."
  sleep 3
done
echo "==> Authenticated with Keycloak Admin CLI."

# ------------------------------------------------------------------------------
# 1. Create Realm `pizza-co`
# ------------------------------------------------------------------------------
if docker exec "${CONTAINER}" "${KCADM}" get "realms/${REALM}" > /dev/null 2>&1; then
  echo "==> Realm '${REALM}' already exists. Updating settings..."
  docker exec "${CONTAINER}" "${KCADM}" update "realms/${REALM}" \
    -s enabled=true \
    -s accessTokenLifespan=900 \
    -s ssoSessionIdleTimeout=1800 \
    -s ssoSessionMaxLifespan=36000
else
  echo "==> Creating realm '${REALM}'..."
  docker exec "${CONTAINER}" "${KCADM}" create realms \
    -s realm="${REALM}" \
    -s enabled=true \
    -s registrationAllowed=false \
    -s resetPasswordAllowed=true \
    -s loginWithEmailAllowed=true \
    -s accessTokenLifespan=900 \
    -s ssoSessionIdleTimeout=1800 \
    -s ssoSessionMaxLifespan=36000
fi

# Allow custom attributes on User Profile in Keycloak 26+
echo "==> Configuring unmanaged user profile attributes on realm '${REALM}'..."
docker exec "${CONTAINER}" "${KCADM}" update "realms/${REALM}/users/profile" \
  -s 'unmanagedAttributePolicy=ENABLED' > /dev/null 2>&1 || true

# ------------------------------------------------------------------------------
# 2. Create Realm Roles
# ------------------------------------------------------------------------------
create_role() {
  local role_name="$1"
  local role_desc="$2"
  if docker exec "${CONTAINER}" "${KCADM}" get "realms/${REALM}/roles/${role_name}" > /dev/null 2>&1; then
    echo "    Role '${role_name}' already exists."
  else
    echo "    Creating role '${role_name}'..."
    docker exec "${CONTAINER}" "${KCADM}" create "realms/${REALM}/roles" \
      -s name="${role_name}" \
      -s description="${role_desc}"
  fi
}

echo "==> Creating Realm Roles..."
create_role "ROLE_CUSTOMER" "Order App customer with access to order_service customer APIs"
create_role "ROLE_DISPATCHER" "Command Center operator with access to command_center_service incident & responder APIs"
create_role "ROLE_RESPONDER" "Field responder with access to dispatch accept/reject, status update, and presence APIs"

# ------------------------------------------------------------------------------
# 3. Create OIDC Clients (Public clients with Direct Access Grants & Standard Flow)
# ------------------------------------------------------------------------------
create_public_client() {
  local client_id="$1"
  local client_name="$2"
  local existing_id
  existing_id=$(docker exec "${CONTAINER}" "${KCADM}" get " clients" -r "${REALM}" -q "clientId=${client_id}" --fields id --format csv --noquotes | tr -d '\r')

  if [[ -n "${existing_id}" ]]; then
    echo "    Client '${client_id}' already exists (id=${existing_id})."
  else
    echo "    Creating OIDC client '${client_id}'..."
    existing_id=$(docker exec "${CONTAINER}" "${KCADM}" create clients -r "${REALM}" -i \
      -s clientId="${client_id}" \
      -s name="${client_name}" \
      -s enabled=true \
      -s publicClient=true \
      -s standardFlowEnabled=true \
      -s directAccessGrantsEnabled=true \
      -s 'redirectUris=["http://localhost:*","http://127.0.0.1:*","exp://localhost:*","pizzaco://*"]' \
      -s 'webOrigins=["*"]' | tr -d '\r')
  fi

  # Add custom user-attribute protocol mappers so downstream services receive profile claims in the JWT
  add_attr_mapper "${existing_id}" "customer-phone-mapper" "customer_phone" "customer_phone"
  add_attr_mapper "${existing_id}" "default-address-mapper" "delivery_default_address" "delivery_default_address"
  add_attr_mapper "${existing_id}" "alt-contact-name-mapper" "alt_contact_name" "alt_contact_name"
  add_attr_mapper "${existing_id}" "alt-contact-phone-mapper" "alt_contact_phone" "alt_contact_phone"
  add_attr_mapper "${existing_id}" "alt-contact-rel-mapper" "alt_contact_relationship" "alt_contact_relationship"
  add_attr_mapper "${existing_id}" "unit-callsign-mapper" "unit_callsign" "unit_callsign"
  add_attr_mapper "${existing_id}" "responder-spec-mapper" "specialization" "specialization"
}

add_attr_mapper() {
  local client_uuid="$1"
  local mapper_name="$2"
  local user_attr="$3"
  local claim_name="$4"

  docker exec "${CONTAINER}" "${KCADM}" create "clients/${client_uuid}/protocol-mappers/models" -r "${REALM}" \
    -s name="${mapper_name}" \
    -s protocol="openid-connect" \
    -s protocolMapper="oidc-usermodel-attribute-mapper" \
    -s 'config."user.attribute"='"${user_attr}" \
    -s 'config."claim.name"='"${claim_name}" \
    -s 'config."jsonType.label"=String' \
    -s 'config."id.token.claim"=true' \
    -s 'config."access.token.claim"=true' \
    -s 'config."userinfo.token.claim"=true' > /dev/null 2>&1 || true
}

echo "==> Creating OIDC Clients..."
create_public_client "pizza-order-app" "Pizza Co. Mobile Order App"
create_public_client "command-center-web" "Pizza Co. Command Center Web Dashboard"
create_public_client "responder-app" "Pizza Co. Responder Web/Mobile App"

# ------------------------------------------------------------------------------
# 4. Helper Function to Provision a User, Password, Role, and Attributes
# ------------------------------------------------------------------------------
provision_user() {
  local username="$1"
  local password="$2"
  local first_name="$3"
  local last_name="$4"
  local email="$5"
  local role_name="$6"
  shift 6

  local user_id
  user_id=$(docker exec "${CONTAINER}" "${KCADM}" get users -r "${REALM}" -q "username=${username}" --fields id --format csv --noquotes | tr -d '\r')

  if [[ -z "${user_id}" ]]; then
    echo "    Creating user '${username}' (${first_name} ${last_name})..."
    user_id=$(docker exec "${CONTAINER}" "${KCADM}" create users -r "${REALM}" -i \
      -s username="${username}" \
      -s firstName="${first_name}" \
      -s lastName="${last_name}" \
      -s email="${email}" \
      -s emailVerified=true \
      -s enabled=true \
      "$@" | tr -d '\r')
  else
    echo "    Updating existing user '${username}' (id=${user_id})..."
    docker exec "${CONTAINER}" "${KCADM}" update "users/${user_id}" -r "${REALM}" \
      -s firstName="${first_name}" \
      -s lastName="${last_name}" \
      -s email="${email}" \
      -s emailVerified=true \
      -s enabled=true \
      "$@"
  fi

  # Set permanent password
  docker exec "${CONTAINER}" "${KCADM}" set-password -r "${REALM}" \
    --username "${username}" \
    --new-password "${password}"

  # Assign realm role
  docker exec "${CONTAINER}" "${KCADM}" add-roles -r "${REALM}" \
    --uusername "${username}" \
    --rolename "${role_name}"
}

# ------------------------------------------------------------------------------
# 5. Provision 5 `order_app` Users (ROLE_CUSTOMER)
# ------------------------------------------------------------------------------
echo "==> Provisioning 5 order_app users (ROLE_CUSTOMER)..."

provision_user "customer1" "PizzaCust1!2026" "Alice" "Mercer" "alice.mercer@example.com" "ROLE_CUSTOMER" \
  -s 'attributes.customer_phone=["+14035550101"]' \
  -s 'attributes.delivery_default_address=["101 Maple Ave NW, Calgary, AB"]' \
  -s 'attributes.alt_contact_name=["Evelyn Mercer"]' \
  -s 'attributes.alt_contact_phone=["+14035550191"]' \
  -s 'attributes.alt_contact_relationship=["Sister"]' \
  -s 'attributes.safe_pin=["2486"]' \
  -s 'attributes.duress_pin=["9999"]'

provision_user "customer2" "PizzaCust2!2026" "Brian" "Vance" "brian.vance@example.com" "ROLE_CUSTOMER" \
  -s 'attributes.customer_phone=["+14035550102"]' \
  -s 'attributes.delivery_default_address=["204 Oak St SW, Calgary, AB"]' \
  -s 'attributes.alt_contact_name=["Thomas Vance"]' \
  -s 'attributes.alt_contact_phone=["+14035550192"]' \
  -s 'attributes.alt_contact_relationship=["Brother"]' \
  -s 'attributes.safe_pin=["1357"]' \
  -s 'attributes.duress_pin=["9999"]'

provision_user "customer3" "PizzaCust3!2026" "Clara" "Sterling" "clara.sterling@example.com" "ROLE_CUSTOMER" \
  -s 'attributes.customer_phone=["+14035550103"]' \
  -s 'attributes.delivery_default_address=["312 Pine Cres NE, Calgary, AB"]' \
  -s 'attributes.alt_contact_name=["Hannah Sterling"]' \
  -s 'attributes.alt_contact_phone=["+14035550193"]' \
  -s 'attributes.alt_contact_relationship=["Mother"]' \
  -s 'attributes.safe_pin=["7531"]' \
  -s 'attributes.duress_pin=["9999"]'

provision_user "customer4" "PizzaCust4!2026" "David" "Kovic" "david.kovic@example.com" "ROLE_CUSTOMER" \
  -s 'attributes.customer_phone=["+14035550104"]' \
  -s 'attributes.delivery_default_address=["418 Cedar Blvd SE, Calgary, AB"]' \
  -s 'attributes.alt_contact_name=["Mark Kovic"]' \
  -s 'attributes.alt_contact_phone=["+14035550194"]' \
  -s 'attributes.alt_contact_relationship=["Father"]' \
  -s 'attributes.safe_pin=["8642"]' \
  -s 'attributes.duress_pin=["9999"]'

provision_user "customer5" "PizzaCust5!2026" "Elena" "Rostova" "elena.rostova@example.com" "ROLE_CUSTOMER" \
  -s 'attributes.customer_phone=["+14035550105"]' \
  -s 'attributes.delivery_default_address=["529 Birch Lane NW, Calgary, AB"]' \
  -s 'attributes.alt_contact_name=["Nadia Rostova"]' \
  -s 'attributes.alt_contact_phone=["+14035550195"]' \
  -s 'attributes.alt_contact_relationship=["Partner"]' \
  -s 'attributes.safe_pin=["4321"]' \
  -s 'attributes.duress_pin=["9999"]'

# ------------------------------------------------------------------------------
# 6. Provision 2 `command_center_web_app` Users (ROLE_DISPATCHER)
# ------------------------------------------------------------------------------
echo "==> Provisioning 2 command_center_web_app users (ROLE_DISPATCHER)..."

provision_user "dispatcher1" "CmdCenter1!2026" "Sarah" "Jenkins" "sarah.jenkins@pizzaco-ops.local" "ROLE_DISPATCHER" \
  -s 'attributes.console_id=["CONSOLE-ALPHA-01"]' \
  -s 'attributes.shift=["DAY_PRIMARY"]'

provision_user "dispatcher2" "CmdCenter2!2026" "Marcus" "Thorne" "marcus.thorne@pizzaco-ops.local" "ROLE_DISPATCHER" \
  -s 'attributes.console_id=["CONSOLE-BRAVO-02"]' \
  -s 'attributes.shift=["NIGHT_PRIMARY"]'

# ------------------------------------------------------------------------------
# 7. Provision 5 `responder_web_app` Users (ROLE_RESPONDER)
# ------------------------------------------------------------------------------
echo "==> Provisioning 5 responder_web_app users (ROLE_RESPONDER)..."

provision_user "responder1" "Responder1!2026" "Liam" "Chen" "liam.chen@pizzaco-resp.local" "ROLE_RESPONDER" \
  -s 'attributes.unit_callsign=["UNIT-101"]' \
  -s 'attributes.specialization=["PATROL_FIRST_RESPONDER"]' \
  -s 'attributes.customer_phone=["+14035550201"]'

provision_user "responder2" "Responder2!2026" "Priya" "Patel" "priya.patel@pizzaco-resp.local" "ROLE_RESPONDER" \
  -s 'attributes.unit_callsign=["EMS-202"]' \
  -s 'attributes.specialization=["PARAMEDIC_ALS"]' \
  -s 'attributes.customer_phone=["+14035550202"]'

provision_user "responder3" "Responder3!2026" "Noah" "Brooks" "noah.brooks@pizzaco-resp.local" "ROLE_RESPONDER" \
  -s 'attributes.unit_callsign=["UNIT-103"]' \
  -s 'attributes.specialization=["TACTICAL_RESPONSE"]' \
  -s 'attributes.customer_phone=["+14035550203"]'

provision_user "responder4" "Responder4!2026" "Maya" "Lin" "maya.lin@pizzaco-resp.local" "ROLE_RESPONDER" \
  -s 'attributes.unit_callsign=["UNIT-104"]' \
  -s 'attributes.specialization=["DOMESTIC_INTERVENTION"]' \
  -s 'attributes.customer_phone=["+14035550204"]'

provision_user "responder5" "Responder5!2026" "Carlos" "Diaz" "carlos.diaz@pizzaco-resp.local" "ROLE_RESPONDER" \
  -s 'attributes.unit_callsign=["EMS-205"]' \
  -s 'attributes.specialization=["TRAUMA_EMS"]' \
  -s 'attributes.customer_phone=["+14035550205"]'

echo ""
echo "==> Provisioning complete! All 12 users (5 customers, 2 dispatchers, 5 responders) are active in realm '${REALM}'."
```

---

## 6. Spring Cloud Gateway (`api-gateway`) Implementation Details

Because `api-gateway` uses **Spring Cloud Gateway (`spring-cloud-starter-gateway`)** on Reactive Netty/WebFlux, security must be configured with `@EnableWebFluxSecurity` and `SecurityWebFilterChain` (never Servlet `SecurityFilterChain`).

### Step 1: Add OAuth2 Resource Server Dependencies to `api-gateway/pom.xml`

Add `spring-boot-starter-oauth2-resource-server` and `spring-boot-starter-security` to [api-gateway/pom.xml](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/api-gateway/pom.xml):

```xml
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-security</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-oauth2-resource-server</artifactId>
        </dependency>
```

### Step 2: Update `api-gateway/src/main/resources/application.yml`

Configure the Keycloak OIDC issuer/JWKS endpoints and update the gateway routes in [api-gateway/src/main/resources/application.yml](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/api-gateway/src/main/resources/application.yml):

```yaml
server:
  port: ${SERVER_PORT:8080}

spring:
  application:
    name: api-gateway
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: ${KEYCLOAK_ISSUER_URI:http://localhost:8081/realms/pizza-co}
          jwk-set-uri: ${KEYCLOAK_JWKS_URI:http://localhost:8081/realms/pizza-co/protocol/openid-connect/certs}
  cloud:
    gateway:
      default-filters:
        - DedupeResponseHeader=Access-Control-Allow-Credentials Access-Control-Allow-Origin
      discovery:
        locator:
          enabled: true
          lower-case-service-id: true
      globalcors:
        cors-configurations:
          '[/**]':
            allowedOriginPatterns:
              - "http://localhost:*"
              - "http://127.0.0.1:*"
            allowedMethods:
              - GET
              - POST
              - PUT
              - PATCH
              - DELETE
              - OPTIONS
            allowedHeaders:
              - "*"
            exposedHeaders:
              - Authorization
              - Idempotency-Key
            allowCredentials: true
            maxAge: 3600
      routes:
        # 1. Customer Order & Public Menu APIs -> order_service (port 8082)
        - id: order-service
          uri: ${ORDER_SERVICE_URL:lb://ORDER_SERVICE}
          predicates:
            - Path=/api/v1/order,/api/v1/order/**,/api/v1/orders,/api/v1/orders/**,/api/v1/order-status,/api/v1/menu,/api/v1/menu/**

        # 2. Responder Presence & Dispatch Action APIs -> responder_service (port 8086)
        - id: responder-service-routes
          uri: ${RESPONDER_SERVICE_URL:lb://RESPONDER_SERVICE}
          predicates:
            - Path=/api/v1/responders/**

        # 3. Command Center Dashboard APIs -> command_center_service (port 8084)
        - id: command-center-service
          uri: ${COMMAND_CENTER_SERVICE_URL:lb://COMMAND_CENTER_SERVICE}
          predicates:
            - Path=/api/v1/dispatch/**

eureka:
  client:
    service-url:
      defaultZone: ${EUREKA_URL:http://localhost:8761/eureka/}
    fetch-registry: true
    register-with-eureka: true

management:
  endpoints:
    web:
      exposure:
        include: health,info,gateway
  endpoint:
    gateway:
      access: unrestricted
    health:
      show-details: always
```

### Step 3: Implement Reactive Security & Keycloak Role Converter (`SecurityConfig.java`)

Create `api-gateway/src/main/java/com/pizzaco/apigateway/config/SecurityConfig.java` to:
1. Extract realm roles (`ROLE_CUSTOMER`, `ROLE_DISPATCHER`, `ROLE_RESPONDER`) from Keycloak's `realm_access.roles` claim.
2. Enforce path-level RBAC for `order_app`, `command_center_web_app`, and `responder_web_app`.
3. Return neutral pizza-store error messages on `401`/`403` so covertness is preserved.

```java
package com.pizzaco.apigateway.config;

import java.nio.charset.StandardCharsets;
import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.config.annotation.web.reactive.EnableWebFluxSecurity;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.ReactiveJwtAuthenticationConverterAdapter;
import org.springframework.security.web.server.SecurityWebFilterChain;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

@Configuration
@EnableWebFluxSecurity
public class SecurityConfig {

    @Bean
    public SecurityWebFilterChain springSecurityFilterChain(ServerHttpSecurity http) {
        return http
            .csrf(ServerHttpSecurity.CsrfSpec::disable)
            .cors( start -> {} )
            .authorizeExchange(exchanges -> exchanges
                // Preflight CORS & Actuator health
                .pathMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .pathMatchers("/actuator/health", "/actuator/info").permitAll()

                // Public Pizza Catalog (no auth required)
                .pathMatchers(HttpMethod.GET, "/api/v1/menu", "/api/v1/menu/**").permitAll()

                // 1. Order App Customers (ROLE_CUSTOMER) -> order_service APIs
                .pathMatchers(
                    "/api/v1/order",
                    "/api/v1/order/**",
                    "/api/v1/orders",
                    "/api/v1/orders/**",
                    "/api/v1/order-status"
                ).hasAuthority("ROLE_CUSTOMER")

                // 2. Command Center Web App Users (ROLE_DISPATCHER) -> command_center_service APIs
                .pathMatchers("/api/v1/dispatch/**").hasAuthority("ROLE_DISPATCHER")

                // 3. Responder App Users (ROLE_RESPONDER) -> responder presence & dispatch response APIs
                .pathMatchers("/api/v1/responders/**").hasAuthority("ROLE_RESPONDER")

                // Deny anything else unless authenticated
                .anyExchange().authenticated()
            )
            .oauth2ResourceServer(oauth2 -> oauth2
                .jwt(jwt -> jwt.jwtAuthenticationConverter(keycloakJwtAuthenticationConverter()))
                .authenticationEntryPoint((exchange, ex) ->
                    writePizzaStoreError(exchange, HttpStatus.UNAUTHORIZED,
                        "Please sign in to your Pizza Co. account to continue."))
                .accessDeniedHandler((exchange, ex) ->
                    writePizzaStoreError(exchange, HttpStatus.FORBIDDEN,
                        "This Pizza Co. rewards feature is not available for your account."))
            )
            .build();
    }

    @Bean
    public Converter<Jwt, Mono<AbstractAuthenticationToken>> keycloakJwtAuthenticationConverter() {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(new KeycloakRealmRoleConverter());
        return new ReactiveJwtAuthenticationConverterAdapter(converter);
    }

    static class KeycloakRealmRoleConverter implements Converter<Jwt, Collection<GrantedAuthority>> {
        @Override
        @SuppressWarnings("unchecked")
        public Collection<GrantedAuthority> convert(Jwt jwt) {
            Map<String, Object> realmAccess = jwt.getClaim("realm_access");
            if (realmAccess == null || !(realmAccess.get("roles") instanceof List<?> roles)) {
                return Collections.emptyList();
            }
            return roles.stream()
                .filter(String.class::isInstance)
                .map(String.class::cast)
                .map(role -> role.startsWith("ROLE_") ? role : "ROLE_" + role)
                .map(SimpleGrantedAuthority::new)
                .collect(Collectors.toList());
        }
    }

    private Mono<Void> writePizzaStoreError(ServerWebExchange exchange, HttpStatus status, String message) {
        var response = exchange.getResponse();
        response.setStatusCode(status);
        response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String body = String.format("{\"status\":%d,\"message\":\"%s\"}", status.value(), message);
        DataBuffer buffer = response.bufferFactory().wrap(body.getBytes(StandardCharsets.UTF_8));
        return response.writeWith(Mono.just(buffer));
    }
}
```

### Step 4: Forward Verified Identity Claims to Downstream Services (`JwtIdentityHeaderFilter.java`)

Create `api-gateway/src/main/java/com/pizzaco/apigateway/config/JwtIdentityHeaderFilter.java` so `order_service` and `command_center_service` receive the authenticated user's UUID (`sub`), name, phone, and address from the gateway-verified token (while stripping any spoofed client headers):

```java
package com.pizzaco.apigateway.config;

import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

@Configuration
public class JwtIdentityHeaderFilter {

    @Bean
    public GlobalFilter relayVerifiedJwtClaimsFilter() {
        return (exchange, chain) -> exchange.getPrincipal()
            .filter(JwtAuthenticationToken.class::isInstance)
            .cast(JwtAuthenticationToken.class)
            .map(JwtAuthenticationToken::getToken)
            .map(jwt -> {
                ServerHttpRequest mutatedRequest = exchange.getRequest().mutate()
                    .headers(headers -> {
                        // Prevent header spoofing from outside clients
                        headers.remove("X-User-Id");
                        headers.remove("X-User-Name");
                        headers.remove("X-User-Phone");
                        headers.remove("X-User-Address");
                    })
                    .header("X-User-Id", jwt.getSubject())
                    .header("X-User-Name", jwt.getClaimAsString("name"))
                    .header("X-User-Phone", jwt.getClaimAsString("customer_phone"))
                    .header("X-User-Address", jwt.getClaimAsString("delivery_default_address"))
                    .header("X-Alt-Contact-Name", jwt.getClaimAsString("alt_contact_name"))
                    .header("X-Alt-Contact-Phone", jwt.getClaimAsString("alt_contact_phone"))
                    .header("X-Alt-Contact-Relationship", jwt.getClaimAsString("alt_contact_relationship"))
                    .header("X-Responder-Callsign", jwt.getClaimAsString("unit_callsign"))
                    .build();
                return exchange.mutate().request(mutatedRequest).build();
            })
            .defaultIfEmpty(exchange)
            .flatMap(chain::filter);
    }
}
```

---

## 7. Step-by-Step Verification & Testing Guide

### 1. Start Keycloak & Provision the 12 Users

```bash
# 1. Start backing infrastructure (Postgres, Kafka, Redis, Keycloak)
docker compose -f infra/docker-compose.yml up -d

# 2. Run the Keycloak provisioning script to create the realm, clients, roles, and 12 users
./infra/keycloak/provision-keycloak-users.sh

# 3. Start the API Gateway on port 8080
cd api-gateway && ./mvnw spring-boot:run
```

### 2. Verify `order_app` Customer Authentication & Gateway Access (`customer1`)

```bash
# Obtain an access token for customer1 (Alice Mercer, ROLE_CUSTOMER)
CUSTOMER_TOKEN=$(curl -s -X POST "http://localhost:8081/realms/pizza-co/protocol/openid-connect/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "client_id=pizza-order-app" \
  -d "grant_type=password" \
  -d "username=customer1" \
  -d "password=PizzaCust1!2026" | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')

# 2a. Place an order via API Gateway (Allowed: ROLE_CUSTOMER -> 201 Created)
curl -i -X POST "http://localhost:8080/api/v1/order" \
  -H "Authorization: Bearer ${CUSTOMER_TOKEN}" \
  -H "Idempotency-Key: 11111111-2222-3333-4444-555555555555" \
  -H "Content-Type: application/json" \
  -d '{
    "orderType": "DELIVERY",
    "location": { "latitude": 51.0534, "longitude": -114.0841, "accuracy": 4.5, "address": "101 Maple Ave NW" },
    "items": [{ "productId": "PEPPERONI_FEAST", "size": "LARGE", "crust": "STUFFED", "quantity": 1 }],
    "addOns": ["DIP_CREAMY_GARLIC"],
    "instructions": "Leave at door"
  }'

# 2b. Verify customer1 CANNOT access Command Center APIs (Blocked by Gateway -> 403 Forbidden)
curl -i -X GET "http://localhost:8080/api/v1/dispatch/incidents" \
  -H "Authorization: Bearer ${CUSTOMER_TOKEN}"
```

### 3. Verify `command_center_web_app` Dispatcher Authentication & Access (`dispatcher1`)

```bash
# Obtain an access token for dispatcher1 (Sarah Jenkins, ROLE_DISPATCHER)
DISPATCHER_TOKEN=$(curl -s -X POST "http://localhost:8081/realms/pizza-co/protocol/openid-connect/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "client_id=command-center-web" \
  -d "grant_type=password" \
  -d "username=dispatcher1" \
  -d "password=CmdCenter1!2026" | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')

# 3a. View active incidents and available responders via API Gateway (Allowed: ROLE_DISPATCHER)
curl -i -X GET "http://localhost:8080/api/v1/dispatch/incidents" \
  -H "Authorization: Bearer ${DISPATCHER_TOKEN}"

curl -i -X GET "http://localhost:8080/api/v1/dispatch/responders" \
  -H "Authorization: Bearer ${DISPATCHER_TOKEN}"
```

### 4. Verify `responder_web_app` Responder Authentication & Dispatch Response (`responder1`)

```bash
# Obtain an access token for responder1 (Officer Liam Chen, ROLE_RESPONDER)
RESPONDER_TOKEN=$(curl -s -X POST "http://localhost:8081/realms/pizza-co/protocol/openid-connect/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "client_id=responder-app" \
  -d "grant_type=password" \
  -d "username=responder1" \
  -d "password=Responder1!2026" | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')

# 4a. Report responder on-duty status and live GPS coordinates (Allowed: ROLE_RESPONDER)
curl -i -X POST "http://localhost:8080/api/v1/responders/presence" \
  -H "Authorization: Bearer ${RESPONDER_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"status": "AVAILABLE", "lat": 51.0510, "lng": -114.0790}'

# 4b. Accept or Reject/Decline a dispatch request from the Command Center (Allowed: ROLE_RESPONDER)
curl -i -X POST "http://localhost:8080/api/v1/responders/dispatches/44444444-4444-4444-4444-444444444444/accept" \
  -H "Authorization: Bearer ${RESPONDER_TOKEN}"

curl -i -X POST "http://localhost:8080/api/v1/responders/dispatches/44444444-4444-4444-4444-444444444444/decline" \
  -H "Authorization: Bearer ${RESPONDER_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"reason": "ENGAGED_ON_PRIORITY_CALL"}'

# 4c. Update responder status (EN_ROUTE / ON_SCENE / RESOLVED)
curl -i -X PATCH "http://localhost:8080/api/v1/responders/dispatches/44444444-4444-4444-4444-444444444444/status" \
  -H "Authorization: Bearer ${RESPONDER_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"status": "EN_ROUTE", "lat": 51.0522, "lng": -114.0815}'
```
