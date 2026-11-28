# ENSF607 Term Project | Pizza_Co_Covert_911

An integrated emergency response platform featuring a discreet pizza-ordering app that serves as a covert 911 emergency alert system, a centralized dispatcher command center & a dedicated responder application for real-time emergency coordination and rapid response.

## What the system does

Someone in danger often cannot safely call 911, for example when an abuser is in the room. Pizza Co. lets them call for help by placing what looks like an ordinary pizza order.

1. **The caller places an order.** The pizza, size, crust, add-ons, and extras secretly describe the emergency. A Cheese Classic means a medical emergency, a Large means top priority, a Stuffed crust means an armed suspect is on scene, and so on. The order also carries the caller's live location and profile.
2. **The order is decoded.** A backend service translates the order into a structured emergency incident with a type, priority, and situational flags. Orders that don't decode cleanly are still treated as emergencies.
3. **A dispatcher sees it in real time.** The command center triages the incident and assigns the nearest available responder.
4. **A responder gets the dispatch.** The responder app shows the incident details and location, and the responder reports progress: accepted, en route, on scene, resolved.
5. **The caller sees normal pizza progress.** As the responder advances, the caller's order tracker moves through "Preparing", "In the oven", "Out for delivery", and "Delivered". This quietly confirms help is coming, and someone watching the screen sees nothing unusual.

Nothing in the ordering app mentions emergencies, responders, or dispatch. A duress cancel code (`9999`) looks like a normal cancellation but escalates the incident to top priority. The full order code is in [pizza_co_menu.md](documentation/implementation_plans/pizza_co_menu.md).

## Architecture

The system is event-driven. Backend services never call each other directly; they communicate through Apache Kafka. Client apps reach the backend only through the API gateway, which validates Keycloak tokens and finds each service through Eureka.

```
Clients: REST, plus Socket.IO long-polling for the two web apps. All traffic goes through the gateway.

  order_app            command_center_web_app            responder_web_app
      │                          │                               │
      └──────────────────────────┼───────────────────────────────┘
                                 v
                       api-gateway :8080  <──>  Keycloak :8081   (sign-in, JWT, roles)
                                 │
                                 │  routes by service name (eureka-server :8761)
                                 ├──> order_service :8082                   (menu, orders)
                                 ├──> live_location_service :8087           (caller GPS)
                                 ├──> order_incident_adapter_service :8083  (order decoding)
                                 ├──> command_center_service :8084          (Socket.IO to dashboard)
                                 └──> responder_service :8086               (Socket.IO to responders)

Kafka flow between services:

  order_service ────────────────── orders.placed ───────────────> order_incident_adapter_service
  order_incident_adapter_service ─ incidents.decoded ───────────> command_center_service
  live_location_service ────────── callers.location-updated ────> command_center_service
  responder_service ────────────── responders.presence-updated ─> command_center_service
  command_center_service ───────── dispatches.assigned ─────────> responder_service, order_service
  command_center_service ───────── dispatches.withdrawn ────────> responder_service
  responder_service ────────────── dispatches.status-changed ───> command_center_service, order_service
```

| Component | Directory | Port | Role |
|-----------|-----------|------|------|
| Order app | `order_app/` | 8085 (Expo) | The covert pizza-ordering app (React Native / Expo). Menu, cart, checkout with location, order tracking and history. Sends live GPS while an order is active. Holds no covert meanings. |
| Command center web app | `command_center_web_app/` | 5173 | Dispatcher dashboard (React + Vite): live incident queue, map, responder fleet, archive, manual assignment and triage. |
| Responder web app | `responder_web_app/` | 5174 | Responder app (React + Vite): duty toggle, GPS reporting, dispatch inbox with alarm, navigation, status reporting. |
| API gateway | `api-gateway/` | 8080 | Single entry point (Spring Cloud Gateway). Validates Keycloak tokens, enforces roles, removes spoofed identity headers, and routes requests. |
| Eureka server | `eureka-server/` | 8761 | Service discovery for the backend services. |
| Order service | `order_service/` | 8082 | Menu, orders, and the pizza order tracker. Publishes orders to Kafka and turns dispatch progress into neutral pizza statuses. |
| Order-incident adapter | `order_incident_adapter_service/` | 8083 | Decodes pizza orders into emergency incidents and checks cancellation PINs. The only place the code's meanings live. No database. |
| Command center service | `command_center_service/` | 8084 | Incident and responder state, nearest-responder matching, declines, cancellations, caller location. Streams updates to the dashboard over Socket.IO. |
| Responder service | `responder_service/` | 8086 | Each responder's dispatch inbox and status history, duty status and location. Streams dispatches to devices over Socket.IO. Password-protected investigation archive. |
| Live location service | `live_location_service/` | 8087 | Receives the caller's GPS while an order is active and publishes it to Kafka. |
| Infrastructure | `infra/` | | Docker Compose for Kafka (and topic creation), Kafka UI, PostgreSQL (one database per service), Redis, and Keycloak (realm, roles, test users). |
| End-to-end tests | `order_app_e2e/`, `web_e2e/` | | Maestro tests for the order app and Playwright tests for the two web apps. See [Software quality checks](#software-quality-checks). |

### Kafka topics

Topics are created by the `kafka-init` container in `infra/docker-compose.yml`, with 3 partitions each.

| Topic | Produced by | Consumed by | Key | Purpose |
|-------|-------------|-------------|-----|---------|
| `orders.placed` | `order_service` | `order_incident_adapter_service` | `userId` | A new, modified, or cancel-requested order |
| `incidents.decoded` | `order_incident_adapter_service` | `command_center_service` | `userId` | An order decoded into an incident |
| `dispatches.assigned` | `command_center_service` | `responder_service`, `order_service` | `incidentId` | A responder was assigned, or reassigned, to an incident |
| `dispatches.withdrawn` | `command_center_service` | `responder_service` | `incidentId` | An incident was taken away from a responder with no new assignment (safe-PIN cancel, responder off duty or silent) |
| `dispatches.status-changed` | `responder_service` | `command_center_service`, `order_service` | `incidentId` | Responder accepted, declined, is en route, on scene, or resolved |
| `responders.presence-updated` | `responder_service` | `command_center_service` | `responderId` | A responder's duty status and location (compacted: latest per responder) |
| `callers.location-updated` | `live_location_service` | `command_center_service` | `userId` | A caller's live GPS while an order is active (compacted: latest per caller) |
| `orders.placed.dlq` | `order_incident_adapter_service` | Manual review | `userId` | Orders the adapter could not process after 3 retries |
| `incidents.decoded.dlq` | `command_center_service` | Manual review | `userId` | Decoded incidents the command center could not process after 3 retries |

Failed events go to the dead-letter topics after retries, so no order is ever silently dropped.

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

Ports, test accounts, and per-service details are in [project_apps_and_services_documentation.md](documentation/implementation_plans/project_apps_and_services_documentation.md).

## Software quality checks

Three test suites each produce a readable report (HTML and PDF) plus JUnit XML for CI.

| Check | What it tests | Needs the platform running? | PDF report |
|-------|---------------|-----------------------------|------------|
| Order app end-to-end (Maestro) | `order_app` on an iOS simulator, through the real backend | Yes | `order_app_e2e/reports/order_app_e2e_report.pdf` |
| Web apps end-to-end (Playwright) | `command_center_web_app` and `responder_web_app`, plus cross-app journeys | Yes | `web_e2e/reports/e2e-report.pdf` |
| Backend unit test coverage (JaCoCo) | The five backend microservices | No | `reports/coverage/unit-test-coverage.pdf` |

The end-to-end suites place real test orders. Each test cancels its orders with the test customer's genuine safe PIN, so no incidents are left open. Copies of the reports handed in with the project are in `_project_artifacts/quality_artifacts/`.

### Order app end-to-end report (Maestro)

Requires Xcode with an iOS simulator (default `iPhone 17`), Expo Go installed on it, and Maestro (`brew install mobile-dev-inc/tap/maestro`).

```bash
./start-all.sh                                  # infra, services, and Metro on :8085
cd order_app_e2e
./scripts/run.sh                                # all journeys, then HTML + PDF reports (~7 minutes)
./scripts/run.sh --include-tags smoke           # the smoke subset
./scripts/run.sh flows/04_checkout_place_order.yaml   # a single journey
E2E_REPORT=html ./scripts/run.sh                # HTML report only (html+pdf | html | none)
python3 scripts/report.py --pdf                 # rebuild the reports from the last run, no re-test
```

Output in `order_app_e2e/reports/`: `html/index.html` (a single self-contained file), `order_app_e2e_report.pdf`, `junit.xml`, and raw screenshots and logs per run in `artifacts/`. The PDF needs Google Chrome, Chromium, or Edge (or `CHROME_PATH`). Details: [order_app_e2e/README.md](order_app_e2e/README.md).

### Web apps end-to-end report (Playwright)

```bash
./start-all.sh                                  # from the repo root
cd web_e2e
npm install && npx playwright install chromium  # first time only
npm test                                        # everything, then HTML + PDF reports
npm run test:smoke                              # or test:cc / test:responder / test:journeys
npm run report                                  # open the HTML report
E2E_PDF=0 npm test                              # skip the PDF
```

Output in `web_e2e/reports/`: `html/` (Playwright HTML report), `e2e-report.pdf` (summary page linking to each project, spec file, and failure), `junit.xml`, and a screenshot, video, and trace for each failure in `artifacts/` (`npx playwright show-trace <trace.zip>`). Details: [web_e2e/README.md](web_e2e/README.md).

### Backend unit test coverage report (JaCoCo)

Runs `./mvnw test` in `order_service`, `order_incident_adapter_service`, `command_center_service`, `responder_service`, and `live_location_service`, and combines their JaCoCo results into one report. Needs Java 17 and Google Chrome (or Chromium, or `CHROME_PATH`) for the PDF. The platform does not need to be running.

```bash
./coverage-report.sh                 # run every service's tests, then build the report
./coverage-report.sh --skip-tests    # rebuild the report from the last test run
./coverage-report.sh --no-pdf        # HTML only
./coverage-report.sh --out DIR       # write somewhere other than reports/coverage
```

Output in `reports/coverage/`: `unit-test-coverage.pdf` (page 1 links to each service), `unit-test-coverage.html`, and each service's own JaCoCo report in `html/<service>/`. A failing test does not stop the run. It is marked FAILED in the report, and the script exits with status 1. For one service only: `cd <service> && ./mvnw test`, then open `target/site/jacoco/index.html`.

## Project links

- [User stories](https://uofc-my.sharepoint.com/:w:/g/personal/angus_cheang_ucalgary_ca/IQAmaQc_wrpGSLjnB52hlAcXAaPDxDF4v-wQ9xoaK2CondQ?e=JqK249)
- [Diagrams](https://lucid.app/lucidchart/6fba526d-97c4-4b73-950f-6001ccf45747/edit?invitationId=inv_ef5e4f22-1e92-4c92-9324-792d605ceae0)

