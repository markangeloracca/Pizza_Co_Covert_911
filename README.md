# ENSF607 Term Project | Pizza_Co_MonoRepo

An integrated emergency response platform featuring a discreet pizza-ordering app that serves as a covert 911 emergency alert system, a centralized dispatcher command center & a dedicated responder application for real-time emergency coordination and rapid response.

## What the system does

Someone in danger often cannot safely call 911, for example when an abuser is in the room. Pizza Co. lets them call for help by placing what looks like an ordinary pizza order.

1. **The caller places an order.** The pizza, size, crust, add-ons, and extras secretly describe the emergency. A Cheese Classic means a medical emergency, a Large means top priority, a Stuffed crust means an armed suspect is on scene, and so on. The order also carries the caller's live location and profile.
2. **The order is decoded.** A backend service translates the order into a structured emergency incident with a type, priority, and situational flags. Orders that don't decode cleanly are still treated as emergencies.
3. **A dispatcher sees it in real time.** The command center triages the incident and assigns the nearest available responder.
4. **A responder gets the dispatch.** The responder app shows the incident details and location, and the responder reports progress: accepted, en route, on scene, resolved.
5. **The caller sees normal pizza progress.** As the responder advances, the caller's order tracker moves through "Preparing", "In the oven", "Out for delivery", and "Delivered". This quietly confirms help is coming, and someone watching the screen sees nothing unusual.

Nothing in the ordering app mentions emergencies, responders, or dispatch. A duress cancel code (`9999`) looks like a normal cancellation but escalates the incident to top priority. The full order code is in [pizza_co_menu.md](pizza_co_menu.md).

## Architecture

The system is event-driven. Services never call each other directly; they communicate through Apache Kafka. Client apps reach the backend only through the API gateway, which authenticates users with Keycloak.

```
order_app ──> api-gateway ──> order_service
                                  │ orders.placed
                                  v
                       order_incident_adapter_service   (decodes order → incident)
                                  │ incidents.decoded
                                  v
command_center_web_app <──> command_center_service      (triage, nearest responder)
                                  │ dispatches.assigned
                                  v
responder_web_app <──> api-gateway ──> responder_service
                                  │ dispatches.status-changed
                                  v
           command_center_service + order_service       (pizza tracker updates)
```

| Component | Directory | Role |
|-----------|-----------|------|
| Order app | `order_app/` | The covert pizza-ordering app (React Native / Expo). Looks and behaves like a real pizza app. |
| Command center web app | `command_center_web_app/` | Dispatcher dashboard (React + Vite) with live incident and responder updates. |
| Responder web app | `responder_web_app/` | Responder app (React + Vite) for receiving dispatches and reporting status. |
| API gateway | `api-gateway/` | Single entry point. Validates Keycloak tokens, enforces roles, and routes requests. |
| Eureka server | `eureka-server/` | Service discovery for the backend services. |
| Order service | `order_service/` | Menu, orders, and the pizza order tracker. Publishes orders to Kafka. |
| Order-incident adapter | `order_incident_adapter_service/` | Decodes pizza orders into emergency incidents. The only place the code's meanings live. |
| Command center service | `command_center_service/` | Triages incidents, matches the nearest available responder, and streams updates over Socket.IO. |
| Responder service | `responder_service/` | Responder dispatch inbox, duty status, and location updates. |
| Infrastructure | `infra/` | Docker Compose for Kafka, PostgreSQL, Redis, Keycloak, and Kafka UI. |

### Kafka topics

| Topic | Produced by | Consumed by |
|-------|-------------|-------------|
| `orders.placed` | `order_service` | `order_incident_adapter_service` |
| `incidents.decoded` | `order_incident_adapter_service` | `command_center_service` |
| `responders.presence-updated` | `responder_service` | `command_center_service` |
| `dispatches.assigned` | `command_center_service` | `responder_service`, `order_service` |
| `dispatches.status-changed` | `responder_service` | `command_center_service`, `order_service` |

Failed events go to dead-letter topics (`orders.placed.dlq`, `incidents.decoded.dlq`) for manual review, so no order is ever lost.

## Tech stack

- **Frontend:** React Native (Expo), React 19 (Vite), TypeScript, Socket.IO client
- **Backend:** Java 17, Spring Boot 3.4, Spring Cloud Gateway, Eureka, Spring Kafka, Socket.IO
- **Messaging:** Apache Kafka (KRaft mode)
- **Identity:** Keycloak (OAuth2 / OIDC)
- **Data:** PostgreSQL, Redis
- **Local infra:** Docker Compose

## Running locally

Requires Docker, Java 17, Maven, and Node.js.

```bash
./start-all.sh          # start infrastructure, backend services, and frontends
./start-all.sh status   # check what is running
./start-all.sh stop     # stop everything
```

| App | URL |
|-----|-----|
| Order app | http://localhost:8085 |
| Command center web app | http://localhost:5173 |
| Responder web app | http://localhost:5174 |
| API gateway | http://localhost:8080 |
| Kafka UI | http://localhost:8090 |
| Keycloak | http://localhost:8081 |
| Eureka | http://localhost:8761 |

Ports, test accounts, and per-service details are in [project_apps_and_services_documentation.md](project_apps_and_services_documentation.md).

## Project links

- [Gantt chart](https://uofc-my.sharepoint.com/:x:/g/personal/angus_cheang_ucalgary_ca/IQDcaWdo6iluQbeQHEH8858GAYM-atzIVu8qFLPaqOis6Cg?e=r9cOGw)
- [User stories](https://uofc-my.sharepoint.com/:w:/g/personal/angus_cheang_ucalgary_ca/IQAmaQc_wrpGSLjnB52hlAcXAaPDxDF4v-wQ9xoaK2CondQ?e=JqK249)
- [Order_Code_v1](https://uofc-my.sharepoint.com/:w:/g/personal/angus_cheang_ucalgary_ca/IQABW5l59TrZQai2Gx-HW4PFAUH5johE__WlAqZc0zSN21Q?e=VSwMOl)
- [Diagrams](https://lucid.app/lucidchart/6fba526d-97c4-4b73-950f-6001ccf45747/edit?invitationId=inv_ef5e4f22-1e92-4c92-9324-792d605ceae0)
