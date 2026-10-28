# Bruno API Collections — Pizza Co. Covert Emergency Dispatch System

This directory contains four ready-to-import **Bruno** API collections for testing all endpoints of **`order_service`**, **`order_incident_adapter_service`**, **`command_center_service`**, and **`responder_service`** through **`api-gateway` (`http://localhost:8080`)** with **Keycloak (`http://localhost:8081`)** authentication and pre-populated request/response examples.

---

## 1. Collections Overview

| Bruno Collection | Directory | Gateway Base Path | Default Keycloak Role(s) |
| :--- | :--- | :--- | :--- |
| **1. Order Service Collection** | [`bruno/order_service_collection`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/bruno/order_service_collection/bruno.json) | `http://localhost:8080/api/v1/menu`<br>`http://localhost:8080/api/v1/order*` | `ROLE_CUSTOMER` (`customer1`–`customer5`) |
| **2. Order Incident Adapter Collection** | [`bruno/order_incident_adapter_service_collection`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/bruno/order_incident_adapter_service_collection/bruno.json) | `http://localhost:8080/api/v1/adapter/**` | `ROLE_DISPATCHER` (`dispatcher1`–`dispatcher2`) |
| **3. Command Center Service Collection** | [`bruno/command_center_service_collection`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/bruno/command_center_service_collection/bruno.json) | `http://localhost:8080/api/v1/dispatch/**` | `ROLE_DISPATCHER` (`dispatcher1`–`dispatcher2`) |
| **4. Responder Service Collection** | [`bruno/responder_service_collection`](responder_service_collection/bruno.json) | `http://localhost:8080/api/v1/responders/**` | `ROLE_RESPONDER` (`responder1`–`responder5`) |

---

## 2. How to Import & Run in Bruno

1. Open the **Bruno** desktop app (or run with Bruno CLI: `bru run --env api-gateway-local`).
2. Click **Open Collection** and select any of the four collection folders:
   - `bruno/order_service_collection`
   - `bruno/order_incident_adapter_service_collection`
   - `bruno/command_center_service_collection`
   - `bruno/responder_service_collection`
3. Select the **`api-gateway-local`** environment in the top-right dropdown of Bruno.
4. Run a login request inside the **`00-auth`** folder first:
   - Its `script:post-response` hook automatically saves `res.body.access_token` into the `{{accessToken}}` environment variable, which is inherited as `Authorization: Bearer {{accessToken}}` by all requests in the collection.
5. Open the **Examples** tab on any request in Bruno to inspect the bundled sample requests and responses.

---

## 3. Pre-Configured Keycloak Credentials (`api-gateway-local` Environment)

| Target Service / App | Username | Password | Keycloak Client ID | Realm Role | Additional Attributes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `order_service` (Customers) | `customer1` | `PizzaCust1!2026` | `pizza-order-app` | `ROLE_CUSTOMER` | Safe PIN: `2486` \| Duress PIN: `9999` |
| `order_service` (Customers) | `customer2` | `PizzaCust2!2026` | `pizza-order-app` | `ROLE_CUSTOMER` | Safe PIN: `1357` \| Duress PIN: `9999` |
| `order_service` (Customers) | `customer3` | `PizzaCust3!2026` | `pizza-order-app` | `ROLE_CUSTOMER` | Safe PIN: `7531` \| Duress PIN: `9999` |
| `order_service` (Customers) | `customer4` | `PizzaCust4!2026` | `pizza-order-app` | `ROLE_CUSTOMER` | Safe PIN: `8642` \| Duress PIN: `9999` |
| `order_service` (Customers) | `customer5` | `PizzaCust5!2026` | `pizza-order-app` | `ROLE_CUSTOMER` | Safe PIN: `4321` \| Duress PIN: `9999` |
| `command_center_service` & `adapter` | `dispatcher1` | `CmdCenter1!2026` | `command-center-web` | `ROLE_DISPATCHER` | Console: `CONSOLE-ALPHA-01` |
| `command_center_service` & `adapter` | `dispatcher2` | `CmdCenter2!2026` | `command-center-web` | `ROLE_DISPATCHER` | Console: `CONSOLE-BRAVO-02` |
| `responder_service` (Responders) | `responder1` | `Responder1!2026` | `responder-app` | `ROLE_RESPONDER` | Callsign: `UNIT-101` |
| `responder_service` (Responders) | `responder2` | `Responder2!2026` | `responder-app` | `ROLE_RESPONDER` | Callsign: `EMS-202` |
| `responder_service` (Responders) | `responder3` | `Responder3!2026` | `responder-app` | `ROLE_RESPONDER` | Callsign: `UNIT-103` |
| `responder_service` (Responders) | `responder4` | `Responder4!2026` | `responder-app` | `ROLE_RESPONDER` | Callsign: `UNIT-104` |
| `responder_service` (Responders) | `responder5` | `Responder5!2026` | `responder-app` | `ROLE_RESPONDER` | Callsign: `EMS-205` |
