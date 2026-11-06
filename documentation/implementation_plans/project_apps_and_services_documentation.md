# Pizza Co. Platform — Complete Applications, Services & Infrastructure Documentation

## 1. Platform Overview

**Pizza Co.** is an event-driven, covert emergency-reporting and dispatch platform disguised as an ordinary pizza delivery ecosystem.
- **Customer Edge (`order_app` → `api-gateway` → `order_service`):** A customer in danger places what looks like a standard pizza order. No emergency terminology ever appears in the UI, HTTP payloads, database tables, or device logs.
- **Anti-Corruption Decoder (`order_incident_adapter_service`):** Consumes raw `orders.placed` events from Apache Kafka, decodes the pizza, size, crust, add-ons, extras, and cancellation/duress PINs per [pizza_co_menu.md](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/pizza_co_menu.md), and publishes structured emergency incidents to `incidents.decoded`.
- **Triage & Dispatch (`command_center_service` ↔ `command_center_web_app` & `responder_web_app`):** Triages decoded incidents, computes Haversine distance to assign the nearest available responder, streams real-time updates via **Socket.IO**, and synchronizes responder progress (`ACCEPTED`, `EN_ROUTE`, `ON_SCENE`, `RESOLVED`) back to the customer's pizza tracker (`PREPARING_IN_KITCHEN` → `IN_THE_OVEN` → `OUT_FOR_DELIVERY` → `DELIVERED`).

---

## 2. Startup Sequence & Port Mapping Table

All platform components are orchestrated in dependency order by [start-all.sh](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/start-all.sh):

| Order | Component | Directory / Container | Port | URL / Endpoint |
| :-: | :--- | :--- | :-: | :--- |
| **1** | **PostgreSQL, Redis, Kafka (KRaft), `kafka-init`, Kafka UI, Keycloak** | [infra/docker-compose.yml](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/infra/docker-compose.yml) | `5432` (or `5433`), `6379`, `9092`, `8090`, `8081` | Kafka UI: `http://localhost:8090`<br>Keycloak: `http://localhost:8081` |
| **2** | **Keycloak Realm & User Provisioning** | [infra/keycloak/provision-keycloak-users.sh](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/infra/keycloak/provision-keycloak-users.sh) | `8081` | Provisions `pizza-co` realm, clients, roles, and 12 users |
| **3** | **Eureka Discovery Server** | `eureka-server/` | `8761` | `http://localhost:8761` |
| **4** | **Order Service (+ Swagger UI)** | `order_service/` | `8082` | `http://localhost:8082/swagger-ui.html` |
| **4** | **Order-Incident Adapter (+ Swagger UI)** | `order_incident_adapter_service/` | `8083` | `http://localhost:8083/swagger-ui.html` |
| **4** | **Command Center Service (+ Swagger UI)** | `command_center_service/` | `8084` | `http://localhost:8084/swagger-ui.html`<br>`http://localhost:8084/actuator/health` |
| **4** | **Responder Service (+ Swagger UI)** | `responder_service/` | `8086` | `http://localhost:8086/swagger-ui.html` |
| **4** | **API Gateway** | `api-gateway/` | `8080` | `http://localhost:8080` |
| **5** | **Command Center Web App** | `command_center_web_app/` | `5173` | `http://localhost:5173` |
| **5** | **Responder Web App** | `responder_web_app/` | `5174` | `http://localhost:5174` |
| **5** | **Order App (Expo Web/Metro)** | `order_app/` | `8085` | `http://localhost:8085` |

---

## 3. End-to-End System Architecture

```
                  OIDC Token Request / Refresh
┌────────────────────┐ ─────────────────────────> ┌──────────────────────┐
│ Client Apps        │ <───────────────────────── │ Keycloak IAM         │
│ • order_app (:8085)│     RS256 Access JWT       │ Realm: pizza-co      │
│ • command_center   │                            │ Port: 8081           │
│   _web_app (:5173) │                            └──────────┬───────────┘
│ • responder_web    │                                       │ JWKS Public Keys
│   _app (:5174)     │                                       ▼
└─────────┬──────────┘                            ┌──────────────────────┐
          │ REST + Bearer JWT & Socket.IO / SSE   │ api-gateway (:8080)  │
          └─────────────────────────────────────> │ • OAuth2 JWT Auth    │
                                                  │ • Role RBAC Filter   │
                                                  │ • Eureka LB Routing  │
                                                  └──┬────────┬───────┬──┘
                    /api/v1/order*, /api/v1/menu*    │        │       │    /api/v1/responders/**
              ┌──────────────────────────────────────┘        │       └──────────────────────────┐
              ▼                                               ▼ /api/v1/dispatch/**              ▼
┌───────────────────────────┐   ┌───────────────────────────────┐   ┌──────────────────────────────┐
│ order_service (:8082)     │   │ command_center_service (:8084)│   │ responder_service (:8086)    │
│ • Menu & covert orders    │   │ • Triage & Haversine matching │   │ • Dispatch inbox & live SSE  │
│ • Pizza tracker           │   │ • Incident & responder state  │   │ • Presence & status relay    │
└─────────────┬─────────────┘   └───────────────▲───────────────┘   └──────────────────────────────┘
              │ orders.placed                   │ incidents.decoded
              ▼                                 │
┌───────────────────────────────────────────────┴───────────────┐
│ order_incident_adapter_service (:8083) • Covert menu decoder  │
└───────────────────────────────────────────────────────────────┘
```

Every service talks to the others only through Kafka:

| Topic | Produced by | Consumed by |
| :--- | :--- | :--- |
| `orders.placed` | `order_service` | `order_incident_adapter_service` |
| `incidents.decoded` | `order_incident_adapter_service` | `command_center_service` |
| `responders.presence-updated` | `responder_service` | `command_center_service` |
| `dispatches.assigned` | `command_center_service` | `responder_service` (dispatch inbox), `order_service` (pizza tracker) |
| `dispatches.status-changed` | `responder_service` | `command_center_service`, `order_service` (pizza tracker) |

---

## 4. Docker Backing Infrastructure (`infra/docker-compose.yml`)

Defined in [infra/docker-compose.yml](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/infra/docker-compose.yml) under Compose project name `pizza-co`.

### 4.1 Apache Kafka (KRaft Mode) & `kafka-init`
- **Container:** `pizza-co-kafka` (`apache/kafka:3.8.0`) on host port **`9092`** (`HOST://localhost:9092` for host Spring Boot services; `INTERNAL://kafka:29092` for Docker containers).
- **Topic Provisioning (`pizza-co-kafka-init`):** Automatically provisions all 7 Kafka topics (3 partitions, replication factor 1) when the broker passes its health check:
  1. `orders.placed` (key: `userId`) — Raw covert order lifecycle events (`ORDER_PLACED`, `ORDER_MODIFIED`, `ORDER_CANCEL_REQUESTED`).
  2. `orders.placed.dlq` (key: `userId`) — Dead-letter topic for undecodable/malformed order events.
  3. `incidents.decoded` (key: `userId` / `victimId`) — Decoded emergency incident events (`INCIDENT_DECODED`).
  4. `incidents.decoded.dlq` (key: `userId`) — Dead-letter topic for command center processing failures.
  5. `responders.presence-updated` (key: `responderId`, `cleanup.policy=compact`) — Latest responder duty status (`AVAILABLE`, `OFF_DUTY`) and GPS coordinates.
  6. `dispatches.assigned` (key: `incidentId`) — Responder dispatch assignments from Command Center to `responder_service` (also read by `order_service` for the pizza tracker).
  7. `dispatches.status-changed` (key: `incidentId`) — Responder status progression (`ACCEPTED`, `DECLINED`, `EN_ROUTE`, `ON_SCENE`, `RESOLVED`).

### 4.2 Kafka UI
- **Container:** `pizza-co-kafka-ui` (`provectuslabs/kafka-ui:v0.7.2`)
- **Port & URL:** **`8090`** (`http://localhost:8090`)
- **Role:** Web dashboard for inspecting Kafka topics, partition offsets, message keys/payloads, and consumer group lag.

### 4.3 Keycloak Identity & Access Management (IAM)
- **Container:** `pizza-co-keycloak` (`quay.io/keycloak/keycloak:26.0`)
- **Port & URL:** **`8081`** (`http://localhost:8081`, Admin Console credentials: `admin` / `admin`)
- **Provisioning Script:** [infra/keycloak/provision-keycloak-users.sh](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/infra/keycloak/provision-keycloak-users.sh)
- **Configured Realm (`pizza-co`):**
  - **OIDC Clients:** `pizza-order-app`, `command-center-web`, `responder-app`
  - **Realm Roles & Provisioned Users (12 Total):**
    - `ROLE_CUSTOMER` (5 users: `customer1` .. `customer5` / `PizzaCust1!2026` .. `PizzaCust5!2026`)
    - `ROLE_DISPATCHER` (2 users: `dispatcher1`, `dispatcher2` / `CmdCenter1!2026`, `CmdCenter2!2026`)
    - `ROLE_RESPONDER` (5 users: `responder1` .. `responder5` / `Responder1!2026` .. `Responder5!2026`)
- **Full Reference:** [keycloak_api_gateway_implementation_plan.md](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/keycloak_api_gateway_implementation_plan.md)

### 4.4 PostgreSQL & Redis
- **PostgreSQL (`pizza-co-postgres`, `postgres:16-alpine`):** Host port **`5432`** (automatically falls back to **`5433`** if host port `5432` is already occupied). Initialized via [infra/postgres/init-db.sql](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/infra/postgres/init-db.sql) with isolated databases `keycloak_db`, `auth_db`, and `order_db`.
- **Redis (`pizza-co-redis`, `redis:7-alpine`):** Host port **`6379`**. Supports idempotency key caching (`Idempotency-Key`) for order mutations.

---

## 5. Spring Boot Microservices & Spring Cloud Infrastructure

All backend services target **Java 17**, **Spring Boot 3.4.3**, and **Spring Cloud 2024.0.0**.

### 5.1 Eureka Service Discovery (`eureka-server/`)
- **Port & Dashboard:** **`8761`** (`http://localhost:8761`)
- **Role:** Netflix Eureka service registry. `api-gateway`, `order_service`, `order_incident_adapter_service`, `command_center_service`, and `responder_service` register with Eureka on startup for dynamic service discovery.

### 5.2 API Gateway (`api-gateway/`)
- **Port & Entry URL:** **`8080`** (`http://localhost:8080`)
- **Tech Stack:** Spring Cloud Gateway (Reactive WebFlux / Netty), Eureka Discovery Client, OAuth2 Resource Server (Keycloak JWT validation).
- **Routing & Role-Based Access Control (RBAC):**
  - `GET /api/v1/menu`, `/api/v1/menu/**` → `order_service` (`:8082`) — Public (`permitAll`)
  - `/api/v1/order`, `/api/v1/order/**`, `/api/v1/orders`, `/api/v1/order-status` → `order_service` (`:8082`) — Requires `ROLE_CUSTOMER` *(planned; currently open until `order_app` sends Keycloak tokens)*
  - `/api/v1/responders/**` → `responder_service` (`:8086`) — Requires `ROLE_RESPONDER` **(enforced)**
  - `/api/v1/dispatch/**` → `command_center_service` (`:8084`) — Requires `ROLE_DISPATCHER` *(planned; currently open until `command_center_web_app` sends Keycloak tokens)*
- **Verified identity headers (`JwtIdentityHeaderFilter`):** for authenticated requests the gateway strips any client-supplied `X-User-*` / `X-Responder-Callsign` headers and sets them from the Keycloak token (`X-User-Id` = Keycloak username, e.g. `responder1`; `X-Responder-Callsign` = `unit_callsign`).

### 5.3 Order Service (`order_service/`)
- **Port & Swagger UI:** **`8082`** (`http://localhost:8082/swagger-ui.html`, OpenAPI JSON: `http://localhost:8082/v3/api-docs`)
- **Responsibilities:**
  1. **Public Pizza Catalog (`GET /api/v1/menu`):** Returns the exact menu item codes (`CHEESE_CLASSIC`, `PEPPERONI_FEAST`, `SUPREME_SPECIAL`, `VEGGIE_DELIGHT`, sizes `PERSONAL`/`MEDIUM`/`LARGE`, crusts `THIN`/`REGULAR`/`STUFFED`, order add-ons `DIP_CREAMY_GARLIC`, `DIP_RANCH`, `BEV_SPRITE_2L`, `BEV_COKE_2L`, `EXTRA_NAPKINS`, item add-on `VEGGIES`, and item extra `KETCHUP`) with ordinary pizza-store descriptions and prices.
  2. **Covert Order Lifecycle (`POST /api/v1/order`, `GET /api/v1/order-status`, `GET /api/v1/orders`, `POST /api/v1/order/{id}/modify`, `POST /api/v1/order/{id}/cancel`):**
     - Enforces `Idempotency-Key` SHA-256 request hashing and strict customer ownership (`404` on mismatch).
     - Publishes `ORDER_PLACED`, `ORDER_MODIFIED`, and `ORDER_CANCEL_REQUESTED` to `orders.placed` (keyed by `userId`).
     - Always answers `200 "Order Cancelled Successfully"` on cancel requests so an abuser watching the screen cannot tell a safe PIN from the duress code (`9999`).
  3. **Covert Pizza Tracker Synchronization (`CovertOrderTracker`):**
     - Consumes `dispatches.assigned` and `dispatches.status-changed` (group `order-service-tracker-group`) and moves the caller's pizza status with the responder: new responder → `PREPARING_IN_KITCHEN`, `ACCEPTED` → `IN_THE_OVEN`, `EN_ROUTE` / `ON_SCENE` → `OUT_FOR_DELIVERY`, `RESOLVED` → `DELIVERED`.
     - A republished assignment for the same responder (e.g. the caller's follow-up order) leaves the tracker where it is; after a `DECLINED`, the next assignment sends it back to the kitchen.

### 5.4 Order-Incident Adapter Service (`order_incident_adapter_service/`)
- **Port & Swagger UI:** **`8083`** (`http://localhost:8083/swagger-ui.html`, OpenAPI JSON: `http://localhost:8083/v3/api-docs`)
- **Responsibilities:**
  1. **Single Source of Truth for Covert Decoding (`CovertIncidentDecoderService`):**
     - Consumes `orders.placed` (group `order-incident-adapter-group`), deduplicates by `eventId`, and translates pizza, size, crust, add-ons, extras, and `cancelCode` into an `IncidentDecodedEvent` (`incidents.decoded`) per [pizza_co_menu.md](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/pizza_co_menu.md).
     - Escalates duress cancellations (`9999` or unverified PIN) to `COERCION_DURESS_ESCALATION` + `PRIORITY_1_CRITICAL_IMMEDIATE` without ever forwarding `cancelCode` downstream.
     - Applies fail-safe defaults (`UNCLASSIFIED_SILENT_ALARM` and `PRIORITY_1_CRITICAL_IMMEDIATE`) for unknown item codes and records them in `unrecognized[]`.
  2. **Dead-Letter Queue Routing:** Retries failed messages 3 times before routing to `orders.placed.dlq`.
  3. **Diagnostic & Preview API (`/api/v1/adapter/codebook`, `/api/v1/adapter/decode-preview`):** Interactive endpoints available in Swagger UI to inspect active codebook mappings and test-decode sample order events.

### 5.5 Command Center Service (`command_center_service/`)
- **Port & Swagger UI:** **`8084`** (`http://localhost:8084/swagger-ui.html`, OpenAPI JSON: `http://localhost:8084/v3/api-docs`)
- **Responsibilities:**
  1. **Incident Lifecycle & Triage Engine (`CommandCenterService`):**
     - Consumes `incidents.decoded` (group `command-center-dispatch-group`), manages `IncidentState` (`NEW`, `TRIAGED`, `NEEDS_REVIEW`, `AWAITING_RESPONDER`, `DISPATCHED`, `ACCEPTED`, `EN_ROUTE`, `ON_SCENE`, `RESOLVED`), merges same-victim (`victimId`) situation updates, and escalates `COERCION_DURESS_ESCALATION` reports.
  2. **Haversine Nearest-Responder Matching:**
     - Maintains a live registry of responders from `responders.presence-updated` (`OFF_DUTY`, `AVAILABLE`, `RESERVED`, `BUSY`).
     - Calculates Haversine distance (`haversineDistanceKm`) to reserve the closest `AVAILABLE` responder and publishes `dispatches.assigned`.
     - Automatically re-matches `AWAITING_RESPONDER` incidents when responders come on duty or resolve an incident, and reassigns to the next nearest responder on `DECLINED`.
  3. **Dispatcher REST API (`/api/v1/dispatch/**`):**
     - Serves `/api/v1/dispatch/incidents`, `/api/v1/dispatch/incidents/{id}/assign`, `/api/v1/dispatch/incidents/{id}/triage`, `/api/v1/dispatch/responders`, and `/api/v1/dispatch/assignments` to `command_center_web_app`.
- **Full Reference:** [command_center_service_implementation_plan.md](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service_implementation_plan.md)

### 5.6 Responder Service (`responder_service/`)
- **Port & Swagger UI:** **`8086`** (`http://localhost:8086/swagger-ui.html`, OpenAPI JSON: `http://localhost:8086/v3/api-docs`)
- **Responsibilities (`/api/v1/responders/**`, `ROLE_RESPONDER` enforced by `api-gateway`):**
  1. **Duty Presence:** Publishes responder duty status and GPS updates to `responders.presence-updated` (key `responderId`).
  2. **Dispatch Inbox:** Consumes `dispatches.assigned` (group `responder-service-dispatch-group`) into each responder's inbox. A responder can only act on **their own** dispatches, and status only moves **forward** (`DISPATCHED → ACCEPTED → EN_ROUTE → ON_SCENE → RESOLVED`, may skip ahead; `DECLINED` only before en route). Invalid moves return `409`; unknown dispatches `404`.
  3. **Status Relay:** `accept`, `decline`, and status updates are published to `dispatches.status-changed` and wait for Kafka's acknowledgement (`503` if Kafka is unavailable), so the app never shows a step the command center didn't receive.
  4. **Live dispatch stream (`GET /api/v1/responders/stream`, Server-Sent Events):** sends `snapshot` on connect, then `dispatch:assigned`, `dispatch:updated` (new information or status) and `dispatch:revoked` (reassigned to another unit) the moment they happen; keep-alive every 10 s.
- **Full Reference:** [responder_service_implementation_plan.md](responder_service_implementation_plan.md)

---

## 6. Frontend Applications

### 6.1 Pizza Co. Order App (`order_app/`)
- **Port & URL:** **`8085`** (`http://localhost:8085` via Expo Web / Metro bundler)
- **Tech Stack:** React Native `0.88`, Expo SDK `58`, React `19`, TypeScript.
- **Role:** Customer-facing mobile/web ordering client. Displays an authentic pizza menu, cart, checkout flow, promo/loyalty cancellation modal, and live pizza delivery tracker. Authenticates as `ROLE_CUSTOMER` (`customer1` .. `customer5`) via Keycloak and calls `order_service` through `api-gateway` (`:8080`).

### 6.2 Command Center Web App (`command_center_web_app/`)
- **Port & URL:** **`5173`** (`http://localhost:5173`)
- **Tech Stack:** React `19`, Vite `6`, Tailwind CSS `v4`, TypeScript, **Socket.IO Client (`socket.io-client`)**.
- **Role:** Real-time operator dashboard for dispatchers (`ROLE_DISPATCHER`: `dispatcher1`, `dispatcher2`). Displays active incidents pinned on a map, priority triage queues, `NEEDS_REVIEW` alerts, live responder locations/states, and Socket.IO event streams (`incident:created`, `incident:updated`, `responder:presence-updated`, `dispatch:assigned`, `dispatch:status-changed`).

### 6.3 Responder Web App (`responder_web_app/`)
- **Port & URL:** **`5174`** (`http://localhost:5174`)
- **Tech Stack:** React `19`, Vite `6`, Tailwind CSS `v4`, TypeScript, Server-Sent Events (live dispatch stream via `api-gateway`).
- **Role:** Field responder application (`ROLE_RESPONDER`: `responder1` .. `responder5`). Responders sign in with Keycloak (client `responder-app`), toggle duty status (`AVAILABLE` / `OFF_DUTY`) and broadcast GPS, are **alerted in real time** (alarm tone, vibration, system notification, flashing tab) when dispatched, see the decoded incident (priority, category, suspect status, tactical flags, location with distance and directions, person in need, emergency contact), accept or decline with a reason, and report `EN_ROUTE` → `ON_SCENE` → `RESOLVED` on a TRIAGED → RESOLVED status tracker. Details: [responder_web_app/README.md](responder_web_app/README.md).

---

## 7. Quick-Start & Lifecycle Commands

```bash
# Start the entire platform (Docker infra, Keycloak users, Eureka, Spring Boot services, and Frontends)
./start-all.sh

# View live status and URLs for all 14 components
./start-all.sh status

# Restart the entire stack
./start-all.sh restart

# Stop all frontend apps, Spring Boot services, and Docker containers
./start-all.sh stop
# (or ./stop-all.sh)
```

### Related Technical Specifications in This Repository
- [pizza_co_menu.md](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/pizza_co_menu.md) — Covert Menu Items, Add-Ons/Extras, Codes & Emergency Meanings
- [kafka_implementation_plan.md](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/kafka_implementation_plan.md) — Kafka KRaft Deployment, Topic Provisioning & Spring Kafka Plan
- [keycloak_api_gateway_implementation_plan.md](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/keycloak_api_gateway_implementation_plan.md) — Keycloak IAM, 12 Provisioned Users/Passwords & API Gateway RBAC Plan
- [command_center_service_implementation_plan.md](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service_implementation_plan.md) — Command Center Service State Machines, Haversine Matching & API Plan
