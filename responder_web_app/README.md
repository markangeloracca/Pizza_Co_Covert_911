# Responder Web App (`responder_web_app`)

Field app for Pizza Co. responders (`ROLE_RESPONDER`). Covers the user stories:

- **Notified of distress-alert dispatches** so they can act quickly — alarm tone, vibration, a system notification when the tab is in the background, a flashing tab title and an on-screen banner, the moment the command center dispatches them.
- **Update the dispatch status** so the command center is updated — the status tracker shows **TRIAGED → DISPATCHED → ACCEPTED → EN ROUTE → ON SCENE → RESOLVED**. TRIAGED and DISPATCHED are set by the command center; the responder accepts (or declines with a reason) and then reports en route, on scene and resolved. Each step is relayed to `command_center_service` through Kafka (`dispatches.status-changed`).
- **Information relayed in real time** (performance) — a live Server-Sent Events stream pushes new dispatches and any new information (e.g. the caller sends a follow-up order or a duress cancel) as it happens. Measured locally: order placed → responder alerted in a median of **16 ms** (worst 112 ms) end to end through the adapter, command center, Kafka, `order_service` and `api-gateway`. The card shows how long each alert took to arrive.

## How it works

| Concern | Implementation |
| --- | --- |
| Sign-in | Keycloak realm `pizza-co`, public client `responder-app` (password grant, as provisioned by `infra/keycloak/provision-keycloak-users.sh`). Only `ROLE_RESPONDER` accounts get in. Tokens renew automatically before they expire; sign-out also ends the Keycloak session. The session is per browser tab. |
| API access | All calls go to `api-gateway` (`/api/v1/responders/**`), which validates the token, requires `ROLE_RESPONDER`, and passes the verified identity (`X-User-Id` = Keycloak username, e.g. `responder1`; `X-Responder-Callsign` = `unit_callsign`) to `order_service`. |
| Live alerts | `GET /api/v1/responders/stream` (SSE, read with `fetch` so the token can be sent). Events: `snapshot`, `dispatch:assigned`, `dispatch:updated`, `dispatch:revoked`. Keep-alive every 10 s; 25 s of silence or a dropped connection triggers reconnect with backoff, and the app polls every 10 s while disconnected. A dispatch that arrives during an outage is still alerted when the stream reconnects. |
| Duty & location | `POST /api/v1/responders/presence` with `AVAILABLE` / `OFF_DUTY` and the location from device GPS, **Pick on map** (tap the map where you are — for computers without GPS), or a demo location. If GPS gives no fix within 15 s the app says why instead of showing *Locating…* forever — sent on change, on ~50 m of movement, and every 15 s while on duty. Going off duty or signing out is blocked while a dispatch is active, so an incident isn't dropped by accident. |
| Navigation | In-app MapLibre map (same library, worker setup and CARTO basemap as `command_center_web_app`) on each dispatch, showing the incident, the responder's live position and the driving route with distance and ETA (OSRM, `VITE_ROUTING_URL`; falls back to a straight line). **Navigate** opens it full screen inside the portal, so the responder never leaves the app; the route re-plans as they move. |
| Status updates | `POST …/dispatches/{incidentId}/accept`, `…/decline`, `PATCH …/dispatches/{incidentId}/status`. Status only moves forward (409 otherwise); a responder can only update their own dispatches (404 otherwise). |

## Getting Started

Needs Keycloak on `:8081` with the `pizza-co` realm provisioned, and the backend (Kafka, Eureka, `order_service`, `order_incident_adapter_service`, `command_center_service`, `api-gateway`) running — see `start-all.sh`.

```bash
cd responder_web_app
npm install
npm run dev        # http://localhost:5174 (proxies /api -> :8080 and /realms -> :8081)
```

Sign in as `responder1` / `Responder1!2026` (… `responder5` / `Responder5!2026`). Allow notifications when asked. On a computer without GPS, choose **Pick on map** (or a **Demo** location) so the command center can match you to nearby incidents.

Without Docker, Keycloak can run locally (Java 21) and be provisioned with the same script:

```bash
KC_BOOTSTRAP_ADMIN_USERNAME=admin KC_BOOTSTRAP_ADMIN_PASSWORD=admin \
  ~/keycloak-26.0.7/bin/kc.sh start-dev --http-port=8081 --hostname=http://localhost:8081
KEYCLOAK_HOME=~/keycloak-26.0.7 KC_INTERNAL_URL=http://localhost:8081 ./infra/keycloak/provision-keycloak-users.sh
```

## Project Structure

```text
responder_web_app/src/
├── components/   # DispatchCard, DispatchMap + NavigationOverlay (MapLibre), StatusTracker, DutyPanel, ConnectionBadge, DispatchHistory, labels (decoded codes -> plain language)
├── hooks/        # useSession, useDispatchFeed (live stream + fallback polling), useAlert, useLocation, usePresence, useRoute
├── pages/        # LoginPage, ResponderDashboard
├── services/     # auth (Keycloak), api (responder REST), dispatchStream (SSE client), routing (OSRM)
└── types/
```
