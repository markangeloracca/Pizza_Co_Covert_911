# Technical Implementation Plan: `command_center_web_app` (MapLibre GL + Filipino-Fill Architecture)

This document defines the complete technical implementation plan for **`command_center_web_app`** (`:5173`), the real-time emergency dispatch and spatial situational-awareness dashboard for the **Pizza Co. Covert Emergency Dispatch System**.

The architecture, UI/UX design system, accessibility standards, and **MapLibre GL v6** mapping implementation are directly modeled on the nearby **[`filipino-fill`](file:///Users/admin/Developer/projects/filipino-fill/README.md)** project (`apps/web`) while integrating with [`command_center_service`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/controller/DispatchController.java) (`:8084`), `api-gateway` (`:8080`), **Keycloak** (`:8090`), and **Socket.IO**.

---

## 1. Architectural Alignment with `filipino-fill`

| Architectural Dimension | Reference Pattern in `filipino-fill` (`apps/web`) | Adaptation in `command_center_web_app` (`:5173`) |
| :--- | :--- | :--- |
| **Mapping Engine** | **MapLibre GL v6** (`maplibre-gl: ^6.14.0`) + `@types/geojson` with Web Worker copied via [`copy-maplibre-worker.mjs`](file:///Users/admin/Developer/projects/filipino-fill/apps/web/scripts/copy-maplibre-worker.mjs) and `setWorkerUrl("/maplibre-gl-worker.mjs")`. | Identical **MapLibre GL v6** setup with `scripts/copy-maplibre-worker.mjs` wired to `predev` and `prebuild` in [`package.json`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/package.json). |
| **Basemaps & City Boundary** | CARTO Positron (Light) & CARTO Dark Matter (Dark) vector styles, bounded to **Calgary** (`CALGARY_BOUNDS`), with `/data/calgary-boundary.geojson` cased line + inverse world mask (`outsideMask`). | Uses the same CARTO Light/Dark styles, Calgary bounds (`[-114.3158, 50.84283]` to `[-113.85991, 51.21243]`), and `/data/calgary-boundary.geojson` city boundary + outside mask. |
| **Map Layering & Pins** | GeoJSON `circle` layer for base points + custom HTML `Marker` elements (`.ff-pin`) with compositor-only CSS animations (`transform` + `opacity` bounce & pulse, respecting `prefers-reduced-motion`). | GeoJSON layers for **Responder Units** (`AVAILABLE`, `RESERVED`, `BUSY`, `OFF_DUTY`) and **Dispatch Vector Lines** (dashed GeoJSON `LineString` from assigned responder to incident) + custom HTML **Incident Pins** (`.cc-pin`) with priority-coded pulsing/bouncing animations (`P1 Critical` red rapid pulse, `P2 Urgent` amber pulse, `P3 Low` sky pin). |
| **Spatial Layout & Floating Panel** | [`MapDashboard`](file:///Users/admin/Developer/projects/filipino-fill/apps/web/src/components/map-dashboard.tsx) + [`SearchPanel`](file:///Users/admin/Developer/projects/filipino-fill/apps/web/src/components/search/search-panel.tsx): Full-screen `h-dvh` map canvas, narrow left navigation rail (`aside`), collapsible top-left floating glass panel (`w-[420px]`), and camera `fitPadding(panelOpen)`. | `CommandCenterDashboard` + `IncidentQueuePanel`: Full-screen `h-dvh` Calgary map canvas, left operator rail, collapsible floating incident queue & search/filter panel (`w-[420px]`), and `fitPadding(panelOpen)` so camera `flyTo`/`fitBounds` never hides incidents under the panel. |
| **Centered Detail Modal** | [`EstablishmentDialog`](file:///Users/admin/Developer/projects/filipino-fill/apps/web/src/components/establishment/establishment-dialog.tsx): Centered modal (`sm:max-w-3xl`) displaying full entity metadata, status badges, contact info, and interactive actions. | `IncidentTriageDialog`: Centered modal (`sm:max-w-3xl`) displaying decoded covert incident details, tactical flags, unrecognized menu items (`NEEDS_REVIEW`), victim profile & emergency contact, timeline, **Triage Override form**, and **Manual Responder Assignment**. |
| **Design System & Accessibility** | Tailwind CSS v4 (`@theme inline`, OKLCH tokens in `globals.css`), Framer Motion micro-interactions, Lucide icons, keyboard shortcuts (`/` to search, `↑`/`↓`/`Enter`/`Esc`), WCAG 2.1 AA contrast (≥ 4.5:1 text, ≥ 3:1 map graphics). | Adopts the exact OKLCH Light/Dark theme token architecture, compositor-only animations, keyboard navigation, and WCAG 2.1 AA contrast-checked tactical badges and map legend. |

---

## 2. System Context & Data Flow

```mermaid
flowchart LR
    subgraph Browser["command_center_web_app (:5173)"]
        UI["CommandCenterDashboard\n(React 19 + Tailwind v4 + Framer Motion)"]
        MAP["DispatchMap\n(MapLibre GL v6 + GeoJSON + Custom Pins)"]
        SIO["Socket.IO Client\n(Real-Time Event Stream)"]
        AUTH["Keycloak Auth Client\n(OIDC Bearer Token)"]
    end

    subgraph Infra["Gateway & IAM"]
        KC["Keycloak (:8090)\nRealm: pizza-co-realm"]
        GW["api-gateway (:8080)\nOAuth2 Resource Server"]
    end

    subgraph Backend["command_center_service (:8084)"]
        REST["DispatchController\n/api/v1/dispatch/*"]
        SVC["CommandCenterService\n(SOLID Orchestrator + Haversine Strategy)"]
    end

    AUTH -->|POST /protocol/openid-connect/token| KC
    UI -->|REST + Bearer JWT| GW
    GW -->|/api/v1/dispatch/**| REST
    REST --> SVC
    SIO <-->|Socket.IO Push Events\nincident:updated / responder:updated / dispatch:assigned| GW
    UI --> MAP
```

---

## 3. Technology Stack & Dependencies

### 3.1 Package Dependencies ([`command_center_web_app/package.json`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/package.json))

| Category | Package | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Core Framework** | `react`, `react-dom` | `^19.0.0` | Component rendering & concurrent state updates |
| **Build Tooling** | `vite`, `@vitejs/plugin-react`, `typescript` | `^6.2.0`, `~5.7.2` | Fast ESM dev server (`:5173`) and production bundler |
| **Mapping Engine** | `maplibre-gl`, `@types/geojson` | `^6.14.0`, `^7946.0.16` | WebGL vector map, Calgary boundary mask, responder & route GeoJSON layers, and animated HTML incident pins |
| **Real-Time Transport** | `socket.io-client` | `^4.8.1` | Bidirectional real-time event streaming for incidents, responders, and dispatch assignments |
| **Styling & Tokens** | `tailwindcss`, `@tailwindcss/vite`, `tw-animate-css` | `^4.0.9`, `^1.4.0` | Tailwind CSS v4 utility classes and OKLCH design tokens |
| **Animations** | `framer-motion` | `^12.0.0` / `^14.2.0` | Panel collapse/expand transitions, incident list enter/exit animations, and reduced-motion support |
| **Icons & UI Primitives** | `lucide-react`, `class-variance-authority`, `clsx`, `tailwind-merge`, `sonner` | Latest | Tactical iconography, component variant styling, and high-priority audio/visual toast alerts (e.g., Duress Code `9999`) |
| **Validation** | `zod` | `^3.24.0` / `^4.0.0` | Runtime validation of REST responses, Socket.IO payloads, and operator triage forms |

### 3.2 MapLibre Worker & Static GeoJSON Assets
Following [`filipino-fill/apps/web/scripts/copy-maplibre-worker.mjs`](file:///Users/admin/Developer/projects/filipino-fill/apps/web/scripts/copy-maplibre-worker.mjs):
1. **`scripts/copy-maplibre-worker.mjs`**: Copies `node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs` to `public/maplibre-gl-worker.mjs` during `predev` and `prebuild`.
2. **`public/data/calgary-boundary.geojson`**: Static simplified polygon of the City of Calgary municipal boundary (copied from `filipino-fill/apps/web/public/data/calgary-boundary.geojson`), enabling the cased boundary line and outside-city dimming mask even when running offline.

---

## 4. Proposed Directory Structure

```text
command_center_web_app/
├── public/
│   ├── data/
│   │   └── calgary-boundary.geojson       # Official City of Calgary boundary polygon
│   └── maplibre-gl-worker.mjs             # Copied automatically by scripts/copy-maplibre-worker.mjs
├── scripts/
│   ├── copy-maplibre-worker.mjs           # Pre-dev / pre-build worker copy script (from filipino-fill)
│   └── check-contrast.mjs                 # WCAG 2.1 AA contrast verifier for Light & Dark themes
├── src/
│   ├── assets/
│   ├── components/
│   │   ├── auth/
│   │   │   └── LoginDrawerOrDialog.tsx    # Keycloak operator login (dispatcher1 / dispatcher2) + quick-fill demo pills
│   │   ├── dashboard/
│   │   │   └── CommandCenterDashboard.tsx # Root spatial layout (Sidebar rail + DispatchMap + Floating Queue + Dialogs)
│   │   ├── incident/
│   │   │   ├── IncidentQueuePanel.tsx     # Top-left collapsible search/filter/queue panel (modeled on SearchPanel)
│   │   │   ├── IncidentDialog.tsx         # Centered triage, timeline & manual dispatch dialog (modeled on EstablishmentDialog)
│   │   │   ├── TacticalFlagsBadges.tsx    # Semantic chips for SILENT_APPROACH, CODE_BLUE, COERCION_DURESS_ALERT, etc.
│   │   │   └── TriageOverrideForm.tsx     # Operator form for PATCH /api/v1/dispatch/incidents/{id}/triage
│   │   ├── layout/
│   │   │   ├── ThemeToggle.tsx            # Light / Dark / System basemap & UI theme switcher
│   │   │   ├── OperatorStatusBar.tsx      # Top-right bar: Socket.IO live badge, KPI counters, operator profile
│   │   │   └── BrandMark.tsx              # Pizza Co. Covert Command tactical emblem
│   │   ├── map/
│   │   │   └── DispatchMap.tsx            # MapLibre GL v6 component (Calgary boundary, responders, dispatch lines, incident pins)
│   │   ├── responder/
│   │   │   └── ResponderFleetDrawer.tsx   # Floating bottom-right / drawer view of responder units & assignment history
│   │   └── ui/                            # Reusable primitives (Dialog, Skeleton, Tooltip, Badge, Button)
│   ├── hooks/
│   │   ├── useDebouncedValue.ts           # Debounced search input hook (from filipino-fill)
│   │   ├── useCommandCenterSocket.ts      # Socket.IO real-time subscription + automatic REST sync fallback
│   │   └── useThemeMode.ts                # Persistent Light/Dark/System theme hook synced with MapLibre basemap
│   ├── services/
│   │   ├── api.ts                         # Typed REST client for /api/v1/dispatch/* with Bearer token & AbortController
│   │   └── auth.ts                        # Keycloak password-grant / OIDC token manager for dispatcher1 & dispatcher2
│   ├── types/
│   │   └── index.ts                       # Strict TypeScript interfaces matching command_center_service DomainModels
│   ├── App.tsx
│   ├── index.css                          # Tailwind v4 + OKLCH tokens + .cc-pin & .maplibregl-* theme rules
│   └── main.tsx
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 5. Domain Data Models (`src/types/index.ts`)

All frontend types map 1-to-1 with [`DomainModels.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/model/DomainModels.java) and [`KafkaEvents.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/model/KafkaEvents.java) in `command_center_service`:

```typescript
export type IncidentCategory =
  | "MEDICAL_EMERGENCY"
  | "DOMESTIC_DISTURBANCE"
  | "VIOLENT_ASSAULT"
  | "UNLAWFUL_CONFINEMENT_OR_STALKING"
  | "UNCLASSIFIED_SILENT_ALARM"

export type PriorityLevel =
  | "PRIORITY_1_CRITICAL_IMMEDIATE"
  | "PRIORITY_2_URGENT"
  | "PRIORITY_3_LOW"

export type SuspectStatus =
  | "SUSPECT_FLED_SCENE"
  | "SUSPECT_ON_SCENE_UNARMED"
  | "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER"
  | "UNKNOWN"

export type IncidentState =
  | "NEW"
  | "TRIAGED"
  | "NEEDS_REVIEW"
  | "AWAITING_RESPONDER"
  | "DISPATCHED"
  | "ACCEPTED"
  | "EN_ROUTE"
  | "ON_SCENE"
  | "RESOLVED"

export type IncidentStatus =
  | "NEW_REPORT"
  | "SITUATION_UPDATE"
  | "CANCELLATION_REQUESTED"
  | "COERCION_DURESS_ESCALATION"

export type ResponderState =
  | "AVAILABLE"
  | "RESERVED"
  | "BUSY"
  | "OFF_DUTY"

export interface Coordinates {
  lat: number
  lng: number
  accuracyMeters?: number | null
  capturedAt?: string | null
}

export interface EmergencyContact {
  name: string
  phone: string
  relationship: string
}

export interface Incident {
  incidentId: string
  sourceOrderId: string
  victimId: string
  victimName: string
  victimPhone: string
  homeAddress: string
  emergencyContact: EmergencyContact | null
  incidentCategory: IncidentCategory
  priorityLevel: PriorityLevel
  suspectStatus: SuspectStatus
  tacticalFlags: string[]
  unrecognized: string[]
  coordinates: Coordinates | null
  fullAddress: string
  covertNotesHistory: string[]
  latestReportStatus: IncidentStatus
  state: IncidentState
  needsOperatorReview: boolean
  assignedResponderId: string | null
  declinedResponderIds: string[]
  createdAt: string
  updatedAt: string
  dispatchedAt: string | null
  acceptedAt: string | null
  enRouteAt: string | null
  onSceneAt: string | null
  resolvedAt: string | null
}

export interface ResponderUnit {
  responderId: string
  callsign: string
  state: ResponderState
  lat: number | null
  lng: number | null
  assignedIncidentId: string | null
  updatedAt: string
}

export interface DispatchAssignment {
  assignmentId: string
  incidentId: string
  orderId: string
  responderId: string
  priorityLevel: PriorityLevel
  incidentCategory: IncidentCategory
  status: string
  reason: string | null
  distanceKm: number | null
  assignedAt: string
  updatedAt: string
}

export interface TriageOverrideRequest {
  incidentCategory?: IncidentCategory
  priorityLevel?: PriorityLevel
  suspectStatus?: SuspectStatus
  operatorNotes?: string
  clearOperatorReview?: boolean
}
```

---

## 6. MapLibre GL Component Specification (`src/components/map/DispatchMap.tsx`)

Modeled directly on [`establishment-map.tsx`](file:///Users/admin/Developer/projects/filipino-fill/apps/web/src/components/map/establishment-map.tsx) in `filipino-fill`, `DispatchMap.tsx` manages four visual layers on top of the CARTO Positron / Dark Matter basemap:

### 6.1 Basemap & Calgary Municipal Boundary Layers
1. **Basemap Style Switching (`MAP_THEME`):**
   - `light`: `https://basemaps.cartocdn.com/gl/positron-gl-style/style.json`
   - `dark`: `https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json` (default for Command Center operations)
2. **Calgary City Limits & Outside Mask:**
   - `calgary-outside-mask` (`fill` layer): Dims territory outside Calgary (`#18181b` at `0.07` opacity in light mode; `#000000` at `0.45` opacity in dark mode).
   - `calgary-boundary-casing` & `calgary-boundary-line` (`line` layers): Draws the cased municipal border in high-contrast blue (`#1d4ed8` light / `#60a5fa` dark).

### 6.2 GeoJSON Layers for Responder Units & Dispatch Routes
1. **Active Dispatch Route Vectors (`dispatch-routes-source` / `dispatch-routes-layer`):**
   - A GeoJSON `FeatureCollection<LineString>` connecting each active incident (`DISPATCHED`, `ACCEPTED`, `EN_ROUTE`, `ON_SCENE`) to its `assignedResponderId`'s current `[lng, lat]`.
   - Styled with a high-contrast dashed line (`line-dasharray: [2, 2]`, `line-width: 2.5`) so dispatchers immediately see which unit is paired with which emergency.
2. **Responder Fleet GeoJSON Layer (`responders-source` / `responder-dots-layer`):**
   - Renders all field responder units (`ResponderUnit[]`) with data-driven circle colors by `ResponderState`:
     - `AVAILABLE`: Emerald (`#10b981` dark / `#059669` light)
     - `RESERVED`: Amber (`#f59e0b` dark / `#d97706` light)
     - `BUSY`: Sky Blue (`#38bdf8` dark / `#0284c7` light)
     - `OFF_DUTY`: Muted Zinc (`#71717a`)
   - Hovering a responder unit displays a MapLibre `Popup` (`.cc-popup`) with the unit's `callsign` (`UNIT-101`), `state`, and assigned `incidentId`.

### 6.3 Animated HTML Markers for Decoded Incidents (`.cc-pin`)
Following the `.ff-pin` architecture in [`filipino-fill/apps/web/src/app/globals.css`](file:///Users/admin/Developer/projects/filipino-fill/apps/web/src/app/globals.css#L144-L227):
- Only `transform` and `opacity` are animated on child elements (`.cc-pin-body`, `.cc-pin-pulse`) so MapLibre's outer positioning transform is never disturbed and zero layout thrashing occurs.
- **Priority & Duress Visual Encoding (Text + Icon + Color for WCAG 1.4.11):**
  - **`PRIORITY_1_CRITICAL_IMMEDIATE` / `COERCION_DURESS_ALERT`**: Crimson pin (`#dc2626` light / `#f87171` dark) with dual expanding pulse rings and bounce animation (`1.4s` cycle). If `COERCION_DURESS_ALERT` (`9999`) or `needsOperatorReview` is active, a high-visibility exclamation badge is rendered on the pin head.
  - **`PRIORITY_2_URGENT`**: Amber/Orange pin (`#ea580c` light / `#fb923c` dark) with single pulse ring.
  - **`PRIORITY_3_LOW`**: Blue pin (`#2563eb` light / `#60a5fa` dark).
  - **`RESOLVED`**: Subtle dimmed marker when the `RESOLVED` filter is active.
- **Smart Camera Ergonomics (`fitPadding(panelOpen)`):**
  - Left padding automatically adjusts (`left: panelOpen ? 460 : 80` on desktop) so `map.flyTo` and `map.fitBounds` center incidents in the visible map area beside the floating queue panel.

---

## 7. Core UI Components & Operator Workflows

### 7.1 `IncidentQueuePanel.tsx` (Modeled on `SearchPanel.tsx`)
Located at the top-left of the viewport (`md:w-[420px]`), collapsible into the left `aside` rail:
1. **Search Combobox (`/` shortcut):**
   - Instant client-side + API-backed filtering across `incidentId`, `victimName`, `fullAddress`, `incidentCategory`, `tacticalFlags`, and `assignedResponderId`.
   - Full keyboard navigation (`ArrowDown`, `ArrowUp` highlights the corresponding pin on the MapLibre canvas via `data-active`, `Enter` opens `IncidentDialog`, `Escape` clears search).
2. **Filter Chips:**
   - **Priority Tabs:** `All`, `P1 Critical`, `P2 Urgent`, `P3 Low`.
   - **Status / Triage Chips:** `Active Only` (default), `Needs Review` (badge count for `needsOperatorReview === true`), `Awaiting Responder`, `Dispatched / En Route`, `Resolved`.
3. **Incident Queue Cards:**
   - Displays priority badge, decoded category icon (`HeartPulse` for Medical, `ShieldAlert` for Domestic, `Siren` for Violent Assault, `Lock` for Unlawful Confinement, `AlertTriangle` for Unclassified Silent Alarm), victim name & address, tactical flag pills, and assigned responder callsign + distance.

### 7.2 `IncidentDialog.tsx` (Modeled on `EstablishmentDialog.tsx`)
Centered dialog (`sm:max-w-3xl`) opened when an operator clicks an incident card or MapLibre pin:
1. **Header & Duress Banner:**
   - If `latestReportStatus === "COERCION_DURESS_ESCALATION"` or `tacticalFlags.includes("COERCION_DURESS_ALERT")`, renders a prominent high-contrast critical banner: *"COERCED CANCELLATION (DURESS PIN 9999) — DO NOT CANCEL DISPATCH; SILENT APPROACH REQUIRED."*
   - If `needsOperatorReview === true`, displays the unrecognized menu codes (`unrecognized: string[]`) and raw covert delivery notes (`covertNotesHistory: string[]`).
2. **Victim & Location Intelligence Grid:**
   - Live GPS coordinates (`lat`, `lng`, `accuracyMeters`), formatted delivery/incident address (with apartment & buzz code), home address, phone link, and `EmergencyContact` card (`name`, `relationship`, `phone`).
3. **Incident Lifecycle Timeline:**
   - Visual step indicator showing timestamps for `Created` → `Dispatched` → `Accepted` → `En Route` → `On Scene` → `Resolved`.
4. **Interactive Operator Controls:**
   - **Manual Responder Assignment (`POST /api/v1/dispatch/incidents/{id}/assign`):** Dropdown/list of `AVAILABLE` (and overridable `RESERVED`/`BUSY`) responders sorted by Haversine distance (`km`) from the incident coordinates, allowing one-click dispatch or reassignment.
   - **Triage Classification Override (`PATCH /api/v1/dispatch/incidents/{id}/triage`):** Allows the operator to reclassify `incidentCategory`, `priorityLevel`, `suspectStatus`, append `[OPERATOR]` notes, and clear the `needsOperatorReview` flag.

### 7.3 `ResponderFleetDrawer.tsx` & `OperatorStatusBar.tsx`
- **Top-Right Operator Status Bar:**
  - Live KPI pills (`Open Incidents`, `P1 Critical`, `Needs Review`, `Available Units`).
  - **Socket.IO Connection Status Pill:** Green pulsing dot when connected to real-time push stream; automatic fallback polling indicator if disconnected.
  - **Keycloak Operator Session Menu:** Shows logged-in operator (`dispatcher1` / `dispatcher2`) with one-click sign-in / switch user modal.
- **Responder Fleet & Assignment History Panel:**
  - Toggleable floating drawer displaying all 5 field responders (`responder1`–`responder5`), their live state (`AVAILABLE`, `RESERVED`, `BUSY`, `OFF_DUTY`), GPS coordinates, and recent `DispatchAssignment` history. Clicking a responder pans the MapLibre camera (`map.easeTo`) to their coordinates.

---

## 8. API & Real-Time Socket.IO Integration Layer

### 8.1 REST API Client (`src/services/api.ts`)
Routes requests through `api-gateway` (`http://localhost:8080/api/v1/dispatch`) or directly to `command_center_service` (`http://localhost:8084/api/v1/dispatch` via Vite proxy / env configuration `VITE_API_BASE_URL`). All static seed fixtures (`CALGARY_SEED_INCIDENTS`, `CALGARY_SEED_RESPONDERS`, `CALGARY_SEED_ASSIGNMENTS`) have been removed so `command_center_web_app` exclusively renders live telemetry from `command_center_service`:

| Function | HTTP Request | Backend Handler |
| :--- | :--- | :--- |
| `getIncidents(signal)` | `GET /api/v1/dispatch/incidents` | [`DispatchController.getIncidents`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/controller/DispatchController.java#L36-L51) |
| `manualAssignResponder(incidentId, responderId)` | `POST /api/v1/dispatch/incidents/{incidentId}/assign` | [`DispatchController.manualAssign`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/controller/DispatchController.java#L68-L82) |
| `triageOverride(incidentId, payload)` | `PATCH /api/v1/dispatch/incidents/{incidentId}/triage` | [`DispatchController.triageOverride`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/controller/DispatchController.java#L84-L98) |
| `getResponders(signal)` | `GET /api/v1/dispatch/responders` | [`DispatchController.getResponders`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/controller/DispatchController.java#L100-L108) |
| `getAssignments(signal)` | `GET /api/v1/dispatch/assignments` | [`DispatchController.getAssignments`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/controller/DispatchController.java#L110-L118) |

### 8.2 Keycloak Authentication (`src/services/auth.ts`)
Integrates with the Keycloak realm `pizza-co-realm` (`http://localhost:8090/realms/pizza-co-realm/protocol/openid-connect/token`) using client `pizza-co-gateway-client`:
- Supports full login with the provisioned Command Center accounts (`dispatcher1` / `CmdCenter#101`, `dispatcher2` / `CmdCenter#102`).
- Attaches `Authorization: Bearer <access_token>` to all REST requests and Socket.IO handshake `auth` headers.
- Includes a graceful local development fallback mode when Keycloak is not running so developers can test `command_center_web_app` directly against `command_center_service` (`:8084`).

### 8.3 Real-Time Socket.IO Hook (`src/hooks/useCommandCenterSocket.ts`) & Live State Updates (`CommandCenterDashboard.tsx`)
- Connects via `socket.io-client` (`io(socketUrl, { path: "/socket.io", transports: ["polling", "websocket"], reconnection: true, reconnectionAttempts: Infinity, auth: { token } })`) using stable callback refs (`useRef`) so state updates never tear down the active socket connection.
- Automatically triggers `fetchTelemetry()` when `socketConnected` transitions to `true` to synchronize the latest live snapshot of incidents, responders, and assignments from `command_center_service`.
- Listens for real-time server events from `SocketIoRealtimeBroadcaster`:
  - `incident:created` / `incident:updated` → Upserts the incident in live state and displays contextual `sonner` toast alerts:
    - **New decoded incident:** `Incoming <Category>` error toast + highlights the incident on the map and queue.
    - **Coerced cancellation (`COERCION_DURESS_ESCALATION`):** `DURESS PIN 9999 Escalation` critical toast + highlights the incident.
    - **Responder status change (`ACCEPTED`, `EN_ROUTE`, `ON_SCENE`, `RESOLVED`, `DISPATCHED`, `AWAITING_RESPONDER`):** `Incident <id> → <state>` info toast + updates incident card, timeline, and map marker in real time.
    - **Follow-up situation update:** `Situation Update (<id>)` warning toast when new tactical flags or covert notes are merged.
  - `responder:updated` → Upserts responder duty status (`AVAILABLE`, `RESERVED`, `BUSY`, `OFF_DUTY`), assigned incident, and live GPS coordinates on the MapLibre GeoJSON layer and fleet drawer in real time.
  - `dispatch:assigned` / `dispatch:status-changed` → Appends/updates `DispatchAssignment` entries in the live assignment log.

---

## 9. Vite Proxy & Environment Configuration

### 9.1 [`vite.config.ts`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/vite.config.ts)
Configure Vite dev server (`:5173`) to proxy `/api/v1/dispatch` and `/socket.io` seamlessly:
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
    port: 5173,
    proxy: {
      '/api/v1/dispatch': {
        target: process.env.VITE_COMMAND_CENTER_TARGET || 'http://localhost:8084',
        changeOrigin: true,
      },
      '/realms': {
        target: process.env.VITE_KEYCLOAK_URL || 'http://localhost:8090',
        changeOrigin: true,
      },
      '/socket.io': {
        target: process.env.VITE_SOCKET_IO_TARGET || 'http://localhost:8084',
        ws: true,
        changeOrigin: true,
      },
    },
  },
})
```

---

## 10. Step-by-Step Implementation Phases

| Phase | Deliverable | Files Created / Updated |
| :---: | :--- | :--- |
| **Phase 1** | **Dependencies, MapLibre Worker & Static Boundary Assets** | Update [`command_center_web_app/package.json`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/package.json) with `maplibre-gl`, `@types/geojson`, `framer-motion`, `lucide-react`, `sonner`, `clsx`, `tailwind-merge`. Add `scripts/copy-maplibre-worker.mjs` and `public/data/calgary-boundary.geojson`. |
| **Phase 2** | **Design Tokens, Theme System & Pin Animations** | Update [`src/index.css`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/index.css) with OKLCH Light/Dark tokens from `filipino-fill`, MapLibre control dark-mode overrides, and `.cc-pin` compositor-only bounce/pulse animations. |
| **Phase 3** | **Domain Types, REST Client, Keycloak Auth & Socket.IO Hook** | Implement `src/types/index.ts`, `src/services/api.ts`, `src/services/auth.ts`, `src/hooks/useCommandCenterSocket.ts`, and `src/hooks/useDebouncedValue.ts`. |
| **Phase 4** | **MapLibre GL `DispatchMap` Component** | Implement `src/components/map/DispatchMap.tsx` with CARTO Positron/Dark Matter styles, Calgary city limits + outside mask, responder GeoJSON layer, responder-to-incident route vectors, animated HTML incident markers, and accessible map legend. |
| **Phase 5** | **Floating Incident Queue Panel, Triage Dialog & Responder Fleet Drawer** | Implement `src/components/incident/IncidentQueuePanel.tsx`, `src/components/incident/IncidentDialog.tsx`, `src/components/incident/TriageOverrideForm.tsx`, `src/components/responder/ResponderFleetDrawer.tsx`, and `src/components/dashboard/CommandCenterDashboard.tsx`. |
| **Phase 6** | **Build, Lint & Contrast Verification** | Run `npm run build` (`tsc -b && vite build`) and `npm run lint` in `command_center_web_app` to verify zero TypeScript or bundler errors. |
