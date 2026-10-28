# Technical Implementation Plan: `responder_web_app` (MapLibre GL + Real-Time Dispatch Alerts)

This document defines the complete technical implementation plan for **`responder_web_app`** (`:5174`), the mobile-first field portal used by responders in the **Pizza Co. Covert Emergency Dispatch System**.

A responder signs in with Keycloak, goes on duty, is **alerted the moment the command center dispatches them**, sees everything they need about the incident (hazards, person in need, live map and driving route), and **reports their progress back to the command center** in one tap. The mapping implementation (**MapLibre GL v6**) and visual language are aligned with [`command_center_web_app`](command_center_web_app_implementation_plan.md), and the app integrates with the responder edge of `order_service` (`:8082`) through `api-gateway` (`:8080`) and **Keycloak** (`:8081`) — see [`responder_service_implementation_plan.md`](responder_service_implementation_plan.md).

| # | User Story | What the Responder Experiences |
| :-: | :--- | :--- |
| **FR-1** | *As a responder, I want to be notified when there is a distress-alert dispatch so that I may act quickly.* | Alarm tone, vibration, a system notification when the app is in the background, a flashing browser tab, and a red banner + highlighted dispatch card — within a fraction of a second. |
| **FR-2** | *As a responder, I want to be able to update the status of the dispatch (TRIAGED, DISPATCHED, ACCEPTED, EN ROUTE, ON SCENE, RESOLVED) so that the command center is updated on the status.* | A six-step status tracker with timestamps and one large button for the next step: **Accept dispatch → I'm en route → Arrived on scene → Resolve incident** (or **Decline** with a reason). Each tap updates the command center. |
| **NFR-1** | *As a responder, I want information relayed to me in real time so I can be well prepared to make the right decisions. (Performance)* | New dispatches and new details appear without refreshing; the card shows how fast each alert arrived (typically **0.0–0.1 s**); if the connection drops the app reconnects by itself and catches up. |

---

## 1. Architectural Alignment with `command_center_web_app`

| Architectural Dimension | Reference Pattern in `command_center_web_app` (`:5173`) | Adaptation in `responder_web_app` (`:5174`) |
| :--- | :--- | :--- |
| **Mapping Engine** | **MapLibre GL v6** (`maplibre-gl: ^6.14.0`) with the Web Worker copied by `scripts/copy-maplibre-worker.mjs` (`predev` / `prebuild`) and `setWorkerUrl("/maplibre-gl-worker.mjs")`. | Identical setup: same `maplibre-gl` version, its own copy of `scripts/copy-maplibre-worker.mjs` wired to `predev` and `prebuild`, and `setWorkerUrl('/maplibre-gl-worker.mjs')`. |
| **Basemap** | CARTO Positron (light) & **CARTO Dark Matter** (dark, default for operations) vector styles. | CARTO **Dark Matter** (`https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json`) — readable at night and in vehicles. |
| **Map Layering & Pins** | Dashed GeoJSON `LineString` from the assigned responder to the incident + custom HTML incident pins with priority-coded pulse. | GeoJSON **driving route** (solid, cased) from the responder to the incident — or a dashed straight line if routing is unavailable — + pulsing red HTML incident pin and a blue "you are here" marker labelled with the responder's callsign. |
| **Layout** | Full-screen `h-dvh` map with a floating incident queue panel for a desktop operator. | **Mobile-first single column** for one-handed use: header → alert banner → duty panel → dispatch card(s) with inline map → history; full-screen in-app navigation on demand. |
| **Detail View** | `IncidentDialog`: centered modal with duress banner, victim & location grid, lifecycle timeline, operator controls. | `DispatchCard`: duress strip, plain-language hazards, location + map, person in need & emergency contact, **status tracker**, responder action buttons. |
| **Design System** | Tailwind CSS v4, dark theme, `lucide-react` icons, WCAG 2.1 AA contrast. | Tailwind CSS v4 dark theme (`slate` palette), `lucide-react` icons, large touch targets (≥ 44 px), `role="alert"` / `role="status"` for screen readers. |
| **Authentication** | Keycloak password grant (`command-center-web` client, `dispatcher1` / `dispatcher2`). | Keycloak password grant (`responder-app` client, `responder1` … `responder5`), `ROLE_RESPONDER` required, automatic token refresh. |
| **Real-Time Transport** | `socket.io-client` hook (`useCommandCenterSocket`). | **Server-Sent Events** stream (`GET /api/v1/responders/stream`) read with `fetch` so the Keycloak token can be sent; reconnect + snapshot re-sync + fallback polling. |

---

## 2. System Context & Data Flow

```mermaid
flowchart LR
    subgraph Browser["responder_web_app (:5174)"]
        UI["ResponderDashboard\n(React 19 + Tailwind v4)"]
        CARD["DispatchCard + StatusTracker"]
        MAP["DispatchMap / NavigationOverlay\n(MapLibre GL v6)"]
        FEED["useDispatchFeed\n(SSE stream + fallback polling)"]
        AUTH["Keycloak Auth Client\n(password grant + refresh)"]
    end

    subgraph Infra["Gateway & IAM"]
        KC["Keycloak (:8081)\nRealm: pizza-co"]
        GW["api-gateway (:8080)\nROLE_RESPONDER + identity headers"]
    end

    subgraph Backend["order_service (:8082) — Responder Edge"]
        REST["ResponderController\n/api/v1/responders/*"]
        HUB["ResponderNotificationHub\n(Server-Sent Events)"]
    end

    subgraph External["Map Services"]
        CARTO["CARTO basemap tiles"]
        OSRM["OSRM routing"]
    end

    CC["command_center_service (:8084)"]

    AUTH -->|POST /realms/pizza-co/.../token| KC
    UI -->|REST + Bearer JWT| GW
    FEED <-->|GET /stream: snapshot / dispatch:assigned / updated / revoked| GW
    GW --> REST
    GW --> HUB
    REST <-->|Kafka: dispatches.assigned / status-changed / presence-updated| CC
    UI --> CARD --> MAP
    MAP --> CARTO
    MAP --> OSRM
```

In development the browser only talks to its own origin (`:5174`): Vite forwards `/api` to `api-gateway` and `/realms` to Keycloak, so there are no cross-origin (CORS) issues.

---

## 3. Technology Stack & Dependencies

### 3.1 Package Dependencies ([`responder_web_app/package.json`](responder_web_app/package.json))

| Category | Package | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Core Framework** | `react`, `react-dom` | `^19.0.0` | Component rendering & state |
| **Build Tooling** | `vite`, `@vitejs/plugin-react`, `typescript` | `^6.2.0`, `^4.3.4`, `~5.7.2` | Dev server (`:5174`) with proxies, production bundler, type checking |
| **Mapping Engine** | `maplibre-gl` | `^6.14.0` | Inline incident map, driving route, full-screen in-app navigation — same version as `command_center_web_app` |
| **Styling** | `tailwindcss`, `@tailwindcss/vite` | `^4.0.9` | Tailwind CSS v4 utility classes (dark theme) |
| **Icons** | `lucide-react` | `^1.62.0` | Tactical iconography (same icon family as the command center) |
| **Linting** | `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks` | `^9.21.0` | Code quality |
| **Removed** | ~~`socket.io-client`~~ | — | No Socket.IO server exists; the live stream uses Server-Sent Events. Removing it also fixed `npm ci` (out-of-date lock file). |

### 3.2 MapLibre Worker
Following `command_center_web_app/scripts/copy-maplibre-worker.mjs`:
1. **`scripts/copy-maplibre-worker.mjs`** copies `node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs` to `public/maplibre-gl-worker.mjs` during `predev` and `prebuild`.
2. **`DispatchMap.tsx`** calls `setWorkerUrl('/maplibre-gl-worker.mjs')` before creating any map.

---

## 4. Directory Structure

```text
responder_web_app/
├── public/
│   └── maplibre-gl-worker.mjs             # Copied automatically by scripts/copy-maplibre-worker.mjs
├── scripts/
│   └── copy-maplibre-worker.mjs           # Pre-dev / pre-build worker copy script (same as command center)
├── src/
│   ├── components/
│   │   ├── DispatchCard.tsx               # Everything about one dispatch + responder action buttons
│   │   ├── StatusTracker.tsx              # TRIAGED → DISPATCHED → ACCEPTED → EN ROUTE → ON SCENE → RESOLVED
│   │   ├── DispatchMap.tsx                # MapLibre GL v6 map: incident pin, responder marker, route layers
│   │   ├── NavigationOverlay.tsx          # Full-screen in-app navigation (portal on <body>)
│   │   ├── DutyPanel.tsx                  # Go on / off duty + location source
│   │   ├── LocationPicker.tsx             # "Pick on map": tap / drag to set the responder's position
│   │   ├── mapConfig.ts                   # Shared MapLibre worker URL + CARTO Dark Matter style
│   │   ├── ConnectionBadge.tsx            # Live / Connecting / Reconnecting pill
│   │   ├── DispatchHistory.tsx            # "Earlier this shift"
│   │   ├── labels.ts                      # Decoded codes → plain language, route summary, distance helpers
│   │   └── index.ts
│   ├── hooks/
│   │   ├── useSession.ts                  # Current signed-in responder
│   │   ├── useDispatchFeed.ts             # Live stream + fallback polling → responder's dispatches
│   │   ├── useAlert.ts                    # Alarm tone, vibration, system notification, flashing title
│   │   ├── useLocation.ts                 # Device GPS or Calgary demo location
│   │   ├── usePresence.ts                 # Reports duty status + location to the command center
│   │   ├── useRoute.ts                    # Driving route, re-planned as the responder moves
│   │   └── index.ts
│   ├── pages/
│   │   ├── LoginPage.tsx                  # Keycloak sign-in form
│   │   ├── ResponderDashboard.tsx         # Main screen: header, banner, duty, active dispatches, history
│   │   └── index.ts
│   ├── services/
│   │   ├── auth.ts                        # Keycloak password grant, token refresh, sign-out
│   │   ├── api.ts                         # Typed REST client for /api/v1/responders/* (auto token refresh)
│   │   ├── dispatchStream.ts              # Server-Sent Events client with reconnect & stall detection
│   │   ├── routing.ts                     # OSRM driving route client
│   │   └── index.ts
│   ├── types/
│   │   └── index.ts                       # Types matching order_service's ResponderDispatchView
│   ├── App.tsx                            # LoginPage or ResponderDashboard
│   ├── index.css                          # Tailwind v4 entry
│   └── main.tsx
├── .env.example
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 5. Domain Data Models (`src/types/index.ts`)

The `Dispatch` type maps 1-to-1 with `ResponderDispatchView` in `order_service` (the command center's `DispatchAssignedEvent` plus `status`, `statusHistory`, `receivedAt`, `updatedAt`):

```typescript
/** Signed-in responder, from their Keycloak token. */
export interface ResponderSession {
  accessToken: string
  refreshToken: string
  accessTokenExpiresAt: number
  refreshTokenExpiresAt: number
  responderId: string          // Keycloak username, e.g. "responder1"
  username: string
  name: string                 // "Liam Chen"
  callsign: string             // "UNIT-101"
  specialization: string | null
}

/** Full lifecycle as shown to the responder. TRIAGED/DISPATCHED are set by the command center. */
export type LifecycleStatus = 'TRIAGED' | 'DISPATCHED' | 'ACCEPTED' | 'EN_ROUTE' | 'ON_SCENE' | 'RESOLVED'

export type DispatchStatus = Exclude<LifecycleStatus, 'TRIAGED'> | 'DECLINED' | 'REASSIGNED'

/** Statuses a responder can report. */
export type ResponderAction = 'ACCEPTED' | 'DECLINED' | 'EN_ROUTE' | 'ON_SCENE' | 'RESOLVED'

export interface StatusChange {
  status: DispatchStatus
  at: string
}

export interface EmergencyContact {
  name: string | null
  phone: string | null
  relationship: string | null
}

export interface Dispatch {
  eventId: string
  occurredAt: string
  incidentId: string
  orderId: string | null
  responderId: string
  priorityLevel: string | null
  incidentCategory: string | null
  suspectStatus: string | null
  tacticalFlags: string[]
  location: { lat?: number | null; lng?: number | null; fullAddress?: string | null } | null
  subject: {
    victimId?: string | null
    name?: string | null
    phone?: string | null
    homeAddress?: string | null
    emergencyContact?: EmergencyContact | null
  } | null
  status: DispatchStatus
  statusHistory: StatusChange[]
  receivedAt: string
  updatedAt: string
}

export type StreamState = 'connecting' | 'live' | 'reconnecting'

export interface Coordinates {
  latitude: number
  longitude: number
}
```

---

## 6. MapLibre GL Component Specification (`src/components/DispatchMap.tsx`)

`DispatchMap.tsx` is used twice: as an **inline map** on every dispatch card, and inside **`NavigationOverlay.tsx`** as a full-screen navigation view.

### 6.1 Basemap
- **Style:** CARTO Dark Matter — `https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json` (no API key needed), the command center's dark-mode basemap.
- **Controls:** `NavigationControl` (zoom; compass in full screen) top-right, compact `AttributionControl` bottom-right.
- **Inline gestures:** `cooperativeGestures: true` — two fingers / Ctrl + scroll to move, so the map never hijacks page scrolling on a phone.
- **Resizing:** a `ResizeObserver` keeps the canvas matching its container (cards and overlays settle after first paint).

### 6.2 Route Layers (`route` GeoJSON source)
1. **`route-casing` + `route-line`:** the OSRM driving route as a cased solid line (`#0c4a6e` casing, `#38bdf8` line, width 5).
2. **`route-straight`:** when no road route is available, a dashed straight line (`line-dasharray: [2, 2]`) from the responder to the incident.
3. **Route source:** `services/routing.ts` → `GET {VITE_ROUTING_URL}/route/v1/driving/{lng,lat};{lng,lat}?overview=full&geometries=geojson` (6 s timeout). `hooks/useRoute.ts` re-plans after the responder moves ~150 m.
4. **Camera:** fits the responder, incident and route; re-frames once when the road route first arrives, and on *Show route*.

### 6.3 HTML Markers
- **Incident pin:** red dot with white border and an expanding `animate-ping` ring (`aria-label="Incident location"`).
- **Responder marker:** blue dot with a soft halo and a callsign label (`UNIT-101`) (`aria-label="Your position (UNIT-101)"`).

### 6.4 Full-Screen Navigation (`NavigationOverlay.tsx`)
- Rendered with `createPortal(…, document.body)` as a `fixed inset-0` dialog (`role="dialog"`, `aria-modal`) so no card styling can clip or cover it; page scrolling is locked while open.
- Header: destination address + route summary (*"807 m · about 2 min drive"*); **✕** (or `Esc`) closes it and returns to the dispatch card.
- **Show route** button re-frames the responder and the incident.
- Replaces the previous external Google Maps link, so the responder never leaves the portal.

---

## 7. Core UI Components & Responder Workflows

### 7.1 `LoginPage.tsx`
- Username + password form (`autocomplete="username"` / `"current-password"`).
- Errors: *"Incorrect username or password."*, *"This account is not a responder account."*, *"Sign-in service is unreachable…"*.
- Submitting also unlocks audio and asks for notification permission (browsers only allow these after a user gesture).

### 7.2 `ResponderDashboard.tsx`
1. **Header:** callsign (`UNIT-101`), name (*Liam Chen*), specialisation, **`ConnectionBadge`** (*Live* / *Connecting…* / *Reconnecting — checking every 10 s*), sign-out (disabled during an active dispatch).
2. **Alert banner:** red pulsing *"New distress-alert dispatch — review and accept below."*; amber *"Command center reassigned #… to another unit."* when revoked.
3. **`DutyPanel`:** *Go on duty* / *Go off duty* (off duty blocked during an active dispatch) and location source: *Device GPS*, **Pick on map** (`LocationPicker` — tap the map or drag the pin; remembered for the tab), or *Demo: Downtown · University District · Chinook Centre · Airport (YYC) · Bowness*.
4. **Active dispatches:** one `DispatchCard` each, newest first; otherwise *"Standing by. You'll be alerted the moment the command center dispatches you."*
5. **`DispatchHistory`:** finished dispatches under *Earlier this shift*.

### 7.3 `DispatchCard.tsx`
| Section | Content |
| :--- | :--- |
| **Header** | Priority badge (**P1 · Critical** red, **P2 · Urgent** orange, **P3 · Low** blue), emergency type, short incident id, *dispatched 1s ago*, *alert delivered in 0.0 s* |
| **Duress strip** | If `COERCION_DURESS_ALERT`: *"Caller was forced to cancel — treat as critical, approach covertly."* |
| **Hazards** | Suspect status (red when on scene) + tactical flags in plain language |
| **Location** | Address, drive distance & time, inline `DispatchMap`, coordinates, **Navigate** |
| **Person in need** | Name, tap-to-call phone, home address, emergency contact with relationship and tap-to-call phone |
| **Status tracker** | `StatusTracker` (§7.4) |
| **Actions** | Next-step button(s) below |

| Current Status | Main Button | Other Options |
| :--- | :--- | :--- |
| `DISPATCHED` | **Accept dispatch** (red) | Decline |
| `ACCEPTED` | **I'm en route** | Decline |
| `EN_ROUTE` | **Arrived on scene** | Resolved before arrival |
| `ON_SCENE` | **Resolve incident** → *Tap again to confirm* | — |

- **Decline** requires a reason: *Already committed to another call · Too far / unable to reach in time · Vehicle or equipment issue · Not qualified for this incident*.
- While sending, the button reads *Sending…* and all actions are disabled (no double taps).
- On `409` / `404` (e.g. already reassigned) the card refreshes to the current state and shows the reason.

**Plain-language labels (`labels.ts`):**

| Decoded Code | Shown As |
| :--- | :--- |
| `SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER` | Suspect on scene — ARMED / imminent danger |
| `SILENT_APPROACH_NO_SIRENS` | Silent approach — no sirens or lights |
| `PARAMEDIC_CODE_BLUE` | Code blue — not breathing / cardiac |
| `STAGE_EMS_NEARBY` | Stage EMS nearby until scene is secure |
| `MULTIPLE_VICTIMS` / `CHILDREN_PRESENT_IN_RESIDENCE` | Multiple victims / Children present |
| `INDICATOR_NOT_MOVING` / `INDICATOR_BLEEDING` | Person not moving / Active bleeding |
| `COERCION_DURESS_ALERT` | Duress — caller was forced to cancel |

### 7.4 `StatusTracker.tsx`
Six numbered steps — **Triaged → Dispatched → Accepted → En route → On scene → Resolved** — each turning green with its time once reached (`TRIAGED` shows *Command*, since the command center performs it). The current step is ringed and marked `aria-current="step"`.

---

## 8. API & Real-Time Integration Layer

### 8.1 REST API Client (`src/services/api.ts`)
All requests go through `api-gateway` (Vite proxy `/api` → `:8080`) with `Authorization: Bearer <token>`; on `401` the token is refreshed once and the request retried.

| Function | HTTP Request | Backend Handler |
| :--- | :--- | :--- |
| `fetchDispatches()` | `GET /api/v1/responders/dispatches` | `ResponderController.getAssignedDispatches` |
| `updatePresence(onDuty, location)` | `POST /api/v1/responders/presence` | `ResponderController.updatePresence` |
| `reportStatus(id, 'ACCEPTED', location)` | `POST /api/v1/responders/dispatches/{incidentId}/accept` | `ResponderController.acceptDispatch` |
| `reportStatus(id, 'DECLINED', location, reason)` | `POST /api/v1/responders/dispatches/{incidentId}/decline` | `ResponderController.declineDispatch` |
| `reportStatus(id, 'EN_ROUTE' \| 'ON_SCENE' \| 'RESOLVED', location)` | `PATCH /api/v1/responders/dispatches/{incidentId}/status` | `ResponderController.updateDispatchStatus` |
| `openDispatchStream(handlers)` | `GET /api/v1/responders/stream` (`text/event-stream`) | `ResponderController.streamDispatches` |

### 8.2 Keycloak Authentication (`src/services/auth.ts`)
Integrates with realm **`pizza-co`** (`/realms/pizza-co/protocol/openid-connect/token`) using public client **`responder-app`**, as provisioned by `infra/keycloak/provision-keycloak-users.sh`:
- **Sign in:** `grant_type=password`; the access token must contain `ROLE_RESPONDER` in `realm_access.roles`.
- **Profile from token:** `preferred_username` → responder id, `name`, `unit_callsign`, `specialization`.
- **Stay signed in:** refreshes the access token 30 s before expiry (one refresh at a time); a failed refresh returns to the login screen.
- **Session scope:** `sessionStorage` per browser tab (two responders can be demoed side by side).
- **Sign out:** reports *off duty*, calls Keycloak's `/logout` with the refresh token, clears the tab.

| Username | Password | Name | Callsign |
| :--- | :--- | :--- | :--- |
| `responder1` | `Responder1!2026` | Liam Chen | UNIT-101 |
| `responder2` | `Responder2!2026` | Priya Patel | EMS-202 |
| `responder3` | `Responder3!2026` | Noah Brooks | UNIT-103 |
| `responder4` | `Responder4!2026` | Maya Lin | UNIT-104 |
| `responder5` | `Responder5!2026` | Carlos Diaz | EMS-205 |

### 8.3 Real-Time Dispatch Stream (`src/services/dispatchStream.ts` + `src/hooks/useDispatchFeed.ts`)
- Reads the Server-Sent Events stream with `fetch` + `TextDecoderStream` (the browser's `EventSource` can't send an `Authorization` header).
- Listens for:
  - `snapshot` → replaces the dispatch list; dispatches that arrived while disconnected **still raise an alert**.
  - `dispatch:assigned` → adds the dispatch, records the alert delay, **raises the alert** (§8.4).
  - `dispatch:updated` → updates the card in place (new flags, duress, status).
  - `dispatch:revoked` → amber *"reassigned to another unit"* banner.
- **Resilience:** the server sends a keep-alive every 10 s; 25 s of silence or a dropped connection → *Reconnecting*, retries after 0.5 s, 1 s, 2 s, 5 s, then every 10 s, and polls `GET /dispatches` every 10 s until the stream is back.

### 8.4 Alerts (`src/hooks/useAlert.ts`)
| Channel | Behaviour |
| :--- | :--- |
| **Alarm tone** | Six alternating 880 / 660 Hz beeps generated with the Web Audio API (no audio file). |
| **Vibration** | `navigator.vibrate([400, 150, 400, 150, 400])` on supporting phones. |
| **System notification** | *"New distress-alert dispatch"* + address, when the app isn't in view (permission asked at sign-in / go on duty). |
| **Tab title** | Flashes *"🚨 New distress-alert dispatch"* until the responder acts or dismisses. |
| **Banner & card** | Red pulsing banner and a red-bordered dispatch card. |

### 8.5 Duty & Location (`src/hooks/usePresence.ts`, `src/hooks/useLocation.ts`)
- Duty changes are sent immediately; while on duty, location is re-sent on ~50 m of movement and every **15 s**.
- After a page reload the duty choice is restored for the tab; nothing is reported until the responder has chosen.
- Location comes from `navigator.geolocation.watchPosition` (high accuracy), a position the responder **picks on the map**, or a fixed Calgary demo location.
- **No endless "Locating…":** if GPS gives no fix within **15 s** (desktops often have no GPS, and some desktop browsers have no location service), the app explains why — blocked permission, position unavailable, or no fix yet — and offers **Pick on map**. It keeps listening for GPS in the background.

---

## 9. Vite Proxy & Environment Configuration

### 9.1 [`vite.config.ts`](responder_web_app/vite.config.ts)
```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5174,
    proxy: {
      // Responder APIs (incl. the live dispatch stream) go through api-gateway, which checks the Keycloak token
      '/api': {
        target: process.env.VITE_API_GATEWAY_TARGET || 'http://localhost:8080',
        changeOrigin: true,
      },
      '/realms': {
        target: process.env.VITE_KEYCLOAK_TARGET || 'http://localhost:8081',
        changeOrigin: true,
      },
    },
  },
})
```

### 9.2 [`.env.example`](responder_web_app/.env.example)
| Variable | Default | Meaning |
| :--- | :--- | :--- |
| `VITE_KEYCLOAK_URL` | *(empty)* | Keycloak base URL; empty = use the Vite proxy |
| `VITE_KEYCLOAK_REALM` | `pizza-co` | Realm |
| `VITE_KEYCLOAK_CLIENT_ID` | `responder-app` | Keycloak client |
| `VITE_API_BASE_URL` | *(empty)* | API base; empty = use the Vite proxy |
| `VITE_ROUTING_URL` | `https://router.project-osrm.org` | Driving-route server (public demo for development; run your own OSRM in production) |

---

## 10. Step-by-Step Implementation Phases

| Phase | Deliverable | Files Created / Updated |
| :---: | :--- | :--- |
| **Phase 1** | **Dependencies, MapLibre Worker & Configuration** | `package.json` (+ `maplibre-gl`, `lucide-react`; − `socket.io-client`; `predev` / `prebuild`), `scripts/copy-maplibre-worker.mjs`, `vite.config.ts`, `.env.example`, `src/vite-env.d.ts`, `index.html`. |
| **Phase 2** | **Domain Types, Keycloak Auth & REST Client** | `src/types/index.ts`, `src/services/auth.ts`, `src/services/api.ts`, `src/hooks/useSession.ts`, `src/pages/LoginPage.tsx`. |
| **Phase 3** | **Real-Time Stream & Alerts** | `src/services/dispatchStream.ts`, `src/hooks/useDispatchFeed.ts`, `src/hooks/useAlert.ts`, `src/components/ConnectionBadge.tsx`. |
| **Phase 4** | **Duty & Location** | `src/hooks/useLocation.ts`, `src/hooks/usePresence.ts`, `src/components/DutyPanel.tsx`, `src/components/LocationPicker.tsx`. |
| **Phase 5** | **Dispatch Card, Status Tracker & Responder Actions** | `src/components/DispatchCard.tsx`, `src/components/StatusTracker.tsx`, `src/components/labels.ts`, `src/components/DispatchHistory.tsx`, `src/pages/ResponderDashboard.tsx`, `src/App.tsx`. |
| **Phase 6** | **MapLibre Map, Driving Route & In-App Navigation** | `src/services/routing.ts`, `src/hooks/useRoute.ts`, `src/components/DispatchMap.tsx`, `src/components/NavigationOverlay.tsx`. |
| **Phase 7** | **Build, Lint & End-to-End Verification** | Run `npm run build` (`tsc -b && vite build`) and `npm run lint` in `responder_web_app` (zero errors), then the browser checks below. |

### 10.1 End-to-End Verification (headless Chrome against the running stack)

| Check | Result |
| :--- | :--- |
| Wrong password rejected; correct sign-in shows name + callsign from the token | ✅ |
| *Go on duty* → command center lists `UNIT-101` as `AVAILABLE` | ✅ |
| Covert order placed → alert on screen with full details | ✅ ~310 ms incl. rendering (network delivery median 16 ms) |
| Accept / En route / On scene / Resolve → command center `ACCEPTED` / `EN_ROUTE` / `ON_SCENE` / `RESOLVED` | ✅ every step |
| Decline with reason → command center reassigns to `EMS-202` | ✅ |
| Inline map shows tiles and the road route; **Navigate** opens full screen and closes back to the card | ✅ |
| `api-gateway` killed mid-shift → *Reconnecting* → *Live*; the dispatch sent during the outage is still alerted | ✅ |

### 10.2 Quick Start & Demo

```bash
cd responder_web_app
npm install
npm run dev            # http://localhost:5174  (needs Keycloak :8081 + backend; see ./start-all.sh)
```

1. Sign in as **`responder1`** / `Responder1!2026` and allow notifications.
2. Choose **Demo: University District** and tap **Go on duty**.
3. Place a covert order near the University (Bruno *order_service_collection → 02-customer-orders → 01-place-order*).
4. The alert sounds and the red dispatch card appears — review hazards, person, map; tap **Navigate**.
5. Tap **Accept dispatch → I'm en route → Arrived on scene → Resolve incident** and watch the command center (`:5173`) update.

### 10.3 Troubleshooting

| Symptom | Fix |
| :--- | :--- |
| No alarm sound | Browsers block sound until a click — sign in or tap *Go on duty* first; check the device isn't muted. |
| Badge shows *Reconnecting* | `api-gateway` or `order_service` is restarting; the app retries and polls every 10 s meanwhile. |
| *"Incorrect username or password"* with the right password | Keycloak realm not provisioned — run `infra/keycloak/provision-keycloak-users.sh`. |
| Command center shows a unit assigned but the portal is empty | The command-center dashboard is showing its built-in demo data (top right: *Calgary Tactical Seed*) or loaded before the backend was up — reload it. |
| Location stuck or *"No GPS fix yet"* although permission is allowed | The computer has no GPS / the browser has no location service (common on Linux desktops). Choose **Pick on map** and tap where you are; phones with GPS work automatically. |
| Map is blank | No internet access to `basemaps.cartocdn.com`, or the worker is missing — start with `npm run dev` (it copies the worker first). |
| *"Road route unavailable — showing straight line"* | OSRM unreachable; distance and straight line still shown. |
