# Command Center Incident Archival & After-Action Review — Implementation Plan

## 1. Objective & Architectural Context

Introduce a comprehensive **Incident Archive & After-Action Review** capability in `command_center_web_app` (backed by `command_center_service`) so dispatchers and command center supervisors can inspect, search, filter, sort, and audit all **resolved**, **completed**, and **verified-cancelled** emergency incidents.

### Key User Experience & Functional Goals
1. **Left Tactical Navigation Rail Entry Point:**
   - Add an **Incident Archive** icon button (`Archive` from `lucide-react`) to the left sidebar navigation rail (`aside`) in [`CommandCenterDashboard.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/components/dashboard/CommandCenterDashboard.tsx), positioned directly below the **Calgary Responder Fleet** button.
   - Provide contextual hover text (both native `title` attribute and a styled tactical tooltip pill on hover/focus) explaining its purpose: *"Incident Archive — Review Resolved, Completed & Cancelled Incidents (A)"*, along with a badge counter showing the number of archived incidents.
2. **Closeable Archive Panel / Modal Dialog (`IncidentArchiveDialog.tsx`):**
   - Launches as a full-featured, closeable master-detail modal dialog (`Escape` key, backdrop click, or top-right close button).
   - Keeps the active tactical queue (`IncidentQueuePanel`) focused on live emergencies while giving operators a dedicated workspace for historical review and post-incident auditing.
3. **Comprehensive Search, Filtering & Domain-Specific Sorting:**
   - **Multi-field search:** Instant search across `incidentId`, `sourceOrderId`, `victimName`, `victimPhone`, `fullAddress`, `homeAddress`, `assignedResponderId`, responder callsign, decoded `incidentCategory` (and covert pizza code), `tacticalFlags`, `unrecognized` codes, and `covertNotesHistory` / operator notes.
   - **Disposition & Severity Filters:** Filter archived incidents by disposition (**All Archived**, **Responder Completed**, **Verified Caller Cancelled**, **Duress `9999` Escalations**, **P1 Critical**) and by `IncidentCategory`.
   - **System-Appropriate Sorting:**
     - **Recently Closed (`RESOLVED_NEWEST`)** — default, sorted by `resolvedAt ?? updatedAt` descending.
     - **Oldest Closed (`RESOLVED_OLDEST`)** — sorted by `resolvedAt ?? updatedAt` ascending.
     - **Recently Reported (`CREATED_NEWEST`)** — sorted by `createdAt` descending.
     - **Highest Operational Severity (`PRIORITY_HIGHEST`)** — Duress `9999` escalations first, then `PRIORITY_1_CRITICAL_IMMEDIATE` → `PRIORITY_2_URGENT` → `PRIORITY_3_LOW`, tie-broken by `resolvedAt` descending.
     - **Longest Resolution Duration (`DURATION_LONGEST`)** — sorted by total elapsed time `(resolvedAt - createdAt)` descending to surface response bottlenecks.
     - **Fastest Resolution Duration (`DURATION_SHORTEST`)** — sorted by total elapsed time `(resolvedAt - createdAt)` ascending.
4. **Rich Post-Incident Inspector & Event Timeline Reconstruction:**
   - Reconstructs a chronological **Incident Event & Dispatch Audit Log** from incident lifecycle timestamps (`createdAt`, `dispatchedAt`, `acceptedAt`, `enRouteAt`, `onSceneAt`, `resolvedAt`), responder assignment transitions (`DispatchAssignment` records including `DISPATCHED`, `DECLINED` with reason, `ACCEPTED`, `EN_ROUTE`, `ON_SCENE`, `RESOLVED`, `CANCELLED`), and covert/operator notes.
   - Computes **SLA & Phase Duration Metrics** (Dispatch Latency, Acceptance Time, En-Route Travel Time, On-Scene Intervention Duration, and Total Incident Duration).
   - Displays **Caller GPS Breadcrumb Trail Summary** (total recorded GPS fixes, caller displacement distance in meters/km, initial vs. final coordinates, and a one-click **"Pinpoint on Map"** action).
   - Supports appending **Post-Incident After-Action Operator Notes** (`PATCH /api/v1/dispatch/incidents/{incidentId}/triage`) and exporting/copying a structured **After-Action Report (JSON / Clipboard Summary)**.

---

## 2. End-to-End Architecture & Data Flow

```mermaid
flowchart LR
    subgraph CC_Service["command_center_service (:8084)"]
        CCS["CommandCenterService"]
        DB[("command_center_db\n(incidents + dispatch_assignments)")]
        WS["Socket.IO\nincident:updated\ndispatch:assigned"]
        REST["GET /api/v1/dispatch/incidents\nGET /api/v1/dispatch/assignments\nPATCH /api/v1/dispatch/incidents/{id}/triage"]
    end

    subgraph CC_Web["command_center_web_app (:5173)"]
        RAIL["Left Tactical Navigation Rail\n(Archive Button + Hover Tooltip)"]
        MODAL["IncidentArchiveDialog\n(Closeable Master-Detail Dialog)"]
        SEARCH["Search + Disposition Filters\n+ Tactical Sort Selector"]
        DETAIL["After-Action Inspector\n(Timeline, SLA Metrics, GPS Trail, Notes)"]
        MAP["DispatchMap (MapLibre GL)\n(Optional Locate / Pinpoint)"]
    end

    CCS --> DB
    CCS --> WS
    CCS --> REST
    REST --> MODAL
    WS --> MODAL
    RAIL -->|"Click or press 'A'"| MODAL
    MODAL --> SEARCH
    SEARCH --> DETAIL
    DETAIL -->|"Locate on Map"| MAP
```

---

## 3. Incident Lifecycle & Archive Classification Semantics

In `command_center_service`, all closed incidents transition to `IncidentState.RESOLVED` (`resolvedAt != null`), but they arrive there through distinct operational paths that operators must distinguish during archival review:

| Archive Disposition | Underlying Condition on `Incident` | Operational Meaning |
| :--- | :--- | :--- |
| **Responder Completed (`COMPLETED`)** | `state === "RESOLVED"` and `latestReportStatus !== "CANCELLATION_REQUESTED"` | Field responder (`assignedResponderId`) completed the intervention and marked the dispatch `RESOLVED`. |
| **Verified Caller Cancelled (`CANCELLED`)** | `state === "RESOLVED"` and `latestReportStatus === "CANCELLATION_REQUESTED"` | Caller cancelled the order in `order_app` using their genuine registered safe PIN (`ORDER_CANCELLED`), standing down any assigned responder. |
| **Duress `9999` Escalated & Resolved (`DURESS_RESOLVED`)** | `state === "RESOLVED"` and (`latestReportStatus === "COERCION_DURESS_ESCALATION"` or `tacticalFlags.includes("COERCION_DURESS_ALERT")`) | Caller entered universal duress PIN `9999` under coercion; incident was escalated to `P1` silent approach and subsequently resolved by a responder on scene. |

---

## 4. Backend Enhancements (`command_center_service` · Port `8084`)

The backend already persists all `Incident` rows (including `RESOLVED` incidents and `location_history`) in `command_center_db` and returns them via `GET /api/v1/dispatch/incidents` and `GET /api/v1/dispatch/assignments`. Two targeted backend improvements ensure complete archival fidelity:

### 4.1 Record Audit Assignment Event on Verified Caller Cancellation
- **File:** [`command_center_service/src/main/java/com/pizzaco/commandcenter/service/CommandCenterService.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/service/CommandCenterService.java)
- **Current Behavior:** In `handleVerifiedCancellation(Incident existing)`, if an incident had an `assignedResponderId` (or was open), the incident transitions to `IncidentState.RESOLVED` with `latestReportStatus = IncidentStatus.CANCELLATION_REQUESTED`, and the responder is freed to `AVAILABLE`, but no `DispatchAssignment` record is appended to `assignmentHistory`.
- **Enhancement:**
  - Record a `DispatchAssignment` audit event with `status = "CANCELLED"` and `reason = "Verified caller PIN cancellation — unit stood down"` (using `existing.assignedResponderId() != null ? existing.assignedResponderId() : "UNASSIGNED"`) so the chronological assignment log in the archive shows the exact timestamp the cancellation occurred.
  - Append a structured audit note to `covertNotesHistory`: `"[SYSTEM] Order cancelled by caller with verified safe PIN; incident closed."` so the textual log is self-explanatory.

### 4.2 Preserve `RESOLVED` State When Appending Post-Incident Operator Notes
- **File:** [`command_center_service/src/main/java/com/pizzaco/commandcenter/service/CommandCenterService.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/service/CommandCenterService.java)
- **Current Behavior:** `triageOverride(String incidentId, TriageOverrideRequest request)` already preserves `existing.state()` when `existing.state() == IncidentState.RESOLVED` and only calls `matchAndDispatch` if `updated.state().isOpen()`.
- **Verification:** Add a unit test in [`CommandCenterServiceTest.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/test/java/com/pizzaco/commandcenter/service/CommandCenterServiceTest.java) verifying that:
  1. Verified cancellation records the cancellation audit trail and sets `resolvedAt`.
  2. Appending an operator after-action note via `triageOverride` on a `RESOLVED` incident persists the note without reopening or re-dispatching the incident.

---

## 5. Frontend Implementation (`command_center_web_app` · Port `5173`)

### 5.1 Types & Helper Utilities (`src/types/index.ts`)
- **File:** [`command_center_web_app/src/types/index.ts`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/types/index.ts)
- Add archival filter and sort types:
  ```ts
  export type ArchiveDispositionFilter =
    | "ALL_ARCHIVED"
    | "COMPLETED"
    | "CANCELLED"
    | "DURESS_9999"
    | "P1_CRITICAL"

  export type ArchiveSortOrder =
    | "RESOLVED_NEWEST"
    | "RESOLVED_OLDEST"
    | "CREATED_NEWEST"
    | "PRIORITY_HIGHEST"
    | "DURATION_LONGEST"
    | "DURATION_SHORTEST"
  ```

### 5.2 New Component: `IncidentArchiveDialog.tsx` (`src/components/incident/IncidentArchiveDialog.tsx`)
Create [`command_center_web_app/src/components/incident/IncidentArchiveDialog.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/components/incident/IncidentArchiveDialog.tsx) with the following structure and capabilities:

#### A. Props Contract
```ts
export interface IncidentArchiveDialogProps {
  open: boolean
  onClose: () => void
  incidents: Incident[]
  responders: ResponderUnit[]
  assignments: DispatchAssignment[]
  onLocateIncidentOnMap: (incident: Incident) => void
  onAppendAfterActionNote: (
    incidentId: string,
    operatorNotes: string
  ) => Promise<void>
}
```

#### B. Top KPI & Telemetry Summary Banner
Displays real-time aggregate metrics across all archived (`state === "RESOLVED"`) incidents:
1. **Total Archived Incidents** (count of all `RESOLVED` incidents)
2. **Responder Completed** (count where `latestReportStatus !== "CANCELLATION_REQUESTED"`)
3. **Verified Cancelled** (count where `latestReportStatus === "CANCELLATION_REQUESTED"`)
4. **Duress `9999` Cases** (count where `latestReportStatus === "COERCION_DURESS_ESCALATION"` or `tacticalFlags.includes("COERCION_DURESS_ALERT")`)
5. **Avg. Resolution Time** (mean duration from `createdAt` to `resolvedAt` formatted as `Xm Ys`)

#### C. Search, Filter & Sort Toolbar
- **Search Input (`type="search"`):**
  - Debounced or instant filtering across:
    - `incident.incidentId`, `incident.sourceOrderId`
    - `incident.victimName`, `incident.victimPhone`, `incident.victimId`
    - `incident.fullAddress`, `incident.homeAddress`
    - `incident.assignedResponderId` and mapped responder `callsign`
    - `CATEGORY_LABELS[incident.incidentCategory].label` and `.pizzaCode`
    - `incident.tacticalFlags` (raw code + human label from `TACTICAL_FLAG_META`)
    - `incident.unrecognized` codes
    - `incident.covertNotesHistory` entries
- **Disposition Filter Chips:**
  - `All Archived` (`ALL_ARCHIVED`)
  - `Completed` (`COMPLETED`)
  - `Cancelled (Safe PIN)` (`CANCELLED`)
  - `Duress 9999` (`DURESS_9999`)
  - `P1 Critical` (`P1_CRITICAL`)
- **Category Filter Select:**
  - `All Categories` or any specific `IncidentCategory`.
- **Sort Order Select (`ArchiveSortOrder`):**
  - `Recently Closed (Newest First)` (`RESOLVED_NEWEST`)
  - `Oldest Closed First` (`RESOLVED_OLDEST`)
  - `Recently Reported (Created Newest)` (`CREATED_NEWEST`)
  - `Highest Severity / Priority First` (`PRIORITY_HIGHEST`)
  - `Longest Resolution Duration` (`DURATION_LONGEST`)
  - `Fastest Resolution Duration` (`DURATION_SHORTEST`)

#### D. Left Pane — Archived Incidents List
- Scrollable list of matching archived incidents with keyboard navigation (`ArrowUp` / `ArrowDown`) and clear visual badges:
  - **Disposition Badge:**
    - `COMPLETED` (Emerald badge with `CheckCircle2` icon)
    - `CANCELLED · SAFE PIN` (Amber/Slate badge with `XCircle` icon)
    - `DURESS 9999 · RESOLVED` (Red/Rose badge with `Siren` icon)
  - **Priority & Category Badges:** `P1` / `P2` / `P3` + `CategoryIcon` and short label.
  - **Subject & Location:** `victimName`, `victimPhone`, `fullAddress`.
  - **Responder & Timing Footer:** Assigned unit callsign, closed timestamp (`resolvedAt`), and total duration badge (e.g., `12m 40s`).

#### E. Right Pane — Comprehensive After-Action Incident Inspector
When an archived incident is selected (defaults to the first matching archived incident):
1. **Header & Action Bar:**
   - Full incident title (`victimName — fullAddress`), `incidentId`, `sourceOrderId`, disposition pill, priority badge, and category badge.
   - **"Locate on Tactical Map"** button: closes or minimizes the archive dialog, centers the MapLibre GL camera on the incident's coordinates, and highlights the incident.
   - **"Copy After-Action Summary"** & **"Download JSON Report"** buttons: exports the complete incident record, SLA timings, and chronological event log.
2. **Response SLA & Phase Duration Breakdown Grid:**
   - Displays each lifecycle stage (`Triaged`, `Dispatched`, `Accepted`, `En Route`, `On Scene`, `Resolved / Closed`) with exact timestamps (`HH:MM:SS`) and the delta duration between stages:
     - *Triage → Dispatch*
     - *Dispatch → Accepted*
     - *Accepted → En Route*
     - *En Route → On Scene*
     - *On Scene → Resolved*
     - *Total Lifecycle Duration (`createdAt → resolvedAt`)*
3. **Chronological Incident Event & Audit Timeline:**
   - Synthesizes a unified, time-ordered list of events from:
     - **Covert Order Decoded (`createdAt`):** Initial category, priority, suspect status, and covert menu mapping (`pizzaCode`, `sizeCode`, `crustCode`).
     - **Responder Dispatch & Status Transitions (`assignments` filtered by `incidentId`):** Every `DISPATCHED`, `DECLINED` (with decline reason and unit ID), `ACCEPTED`, `EN_ROUTE`, `ON_SCENE`, `RESOLVED`, or `CANCELLED` event with timestamp and Haversine distance (`distanceKm`).
     - **Duress `9999` Escalation Alert** (if triggered).
     - **Caller Live GPS Breadcrumb Checkpoints** (initial fix, movement checkpoints, and final fix prior to resolution).
     - **Covert Delivery Notes & Operator Triage Annotations** (`covertNotesHistory`).
4. **Subject, Emergency Contact & Recorded GPS Movement Summary:**
   - Victim contact details (`victimName`, `victimPhone`, `homeAddress`, `fullAddress`, `emergencyContact`).
   - GPS Trail Intelligence card:
     - Final coordinates (`lat`, `lng`, `±accuracyMeters`).
     - Breadcrumb trail count (`locationHistory?.length ?? 0` fixes) and total cumulative path distance traveled by the caller during the incident (computed via `haversineDistanceKm` across `locationHistory`).
5. **Decoded Tactical Flags & Covert Menu Triggers:**
   - Lists every decoded tactical flag (`SILENT_APPROACH_NO_SIRENS`, `COERCION_DURESS_ALERT`, `MULTIPLE_VICTIMS`, etc.) alongside the covert menu item that triggered it (`TACTICAL_FLAG_META[flag].covertSource`), plus any `unrecognized` menu codes.
6. **Post-Incident After-Action Note Form:**
   - Allows the operator to append an archival review note (e.g., *"After-action debrief completed with CPS-101; bodycam ref #8821"*) via `onAppendAfterActionNote`, which calls `PATCH /api/v1/dispatch/incidents/{incidentId}/triage` and immediately updates the incident's `covertNotesHistory`.

---

### 5.3 Left Tactical Navigation Rail & Dashboard Wiring (`CommandCenterDashboard.tsx`)
- **File:** [`command_center_web_app/src/components/dashboard/CommandCenterDashboard.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/components/dashboard/CommandCenterDashboard.tsx)
- **State & Memoized Counts:**
  - Add `const [archiveOpen, setArchiveOpen] = useState(false)`
  - Compute `archivedIncidentsCount`:
    ```ts
    const archivedIncidentsCount = useMemo(
      () => incidents.filter((i) => i.state === "RESOLVED").length,
      [incidents]
    )
    ```
- **Left Navigation Rail Button with Hover Context:**
  - Position an `Archive` icon button in the left `<aside>` navigation rail directly below the **Responder Fleet** (`Radio`) button.
  - Include both the native `title="Incident Archive — Review Resolved, Completed & Cancelled Incidents (A)"` attribute and a styled hover tooltip (`group relative` + floating label pill on `group-hover:opacity-100 group-focus-visible:opacity-100`) so hovering any rail button gives immediate textual context.
  - Display a count badge (`archivedIncidentsCount`) on the button when `archivedIncidentsCount > 0`.
  - Add keyboard shortcut `a` (when not focused in an `<input>`, `<textarea>`, or `<select>`) to toggle the Incident Archive dialog.
- **Map Pin Visibility When Locating an Archived Incident:**
  - When an operator clicks **"Locate on Tactical Map"** inside `IncidentArchiveDialog`, close `IncidentArchiveDialog`, switch `filterMode` to `"RESOLVED"` (or include `focusedIncidentId` in the map's rendered incidents), focus the MapLibre camera on `incident.coordinates`, and open/highlight the incident so the operator can see its exact geographic context on the Calgary map.
- **Simulated Demo Data Support:**
  - Enhance or add a helper in `IncidentArchiveDialog` (or dashboard simulation) so if an operator is testing in offline/demo mode and wants to test archival workflows, they can also resolve an active simulated incident or seed sample resolved/cancelled archival records.

---

## 6. Files to Modify & Create

| Component | File Path | Action |
| :--- | :--- | :--- |
| **Documentation** | [`documentation/command_center_incident_archival.md`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/documentation/command_center_incident_archival.md) | **Create** (this plan) |
| **Command Center Service** | [`command_center_service/src/main/java/com/pizzaco/commandcenter/service/CommandCenterService.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/service/CommandCenterService.java) | **Modify** (`handleVerifiedCancellation` audit note + `CANCELLED` assignment record) |
| **Command Center Service Tests** | [`command_center_service/src/test/java/com/pizzaco/commandcenter/service/CommandCenterServiceTest.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/test/java/com/pizzaco/commandcenter/service/CommandCenterServiceTest.java) | **Modify** (add unit tests for verified cancellation audit record & post-resolution operator note) |
| **Web App Types** | [`command_center_web_app/src/types/index.ts`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/types/index.ts) | **Modify** (add `ArchiveDispositionFilter` and `ArchiveSortOrder` types) |
| **Web App Archive Dialog** | [`command_center_web_app/src/components/incident/IncidentArchiveDialog.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/components/incident/IncidentArchiveDialog.tsx) | **Create** (closeable master-detail archive dialog with KPI strip, search, disposition/category filters, 6 sort modes, SLA breakdown, chronological event reconstruction, GPS trail summary, after-action note form, and JSON/clipboard export) |
| **Web App Dashboard & Left Rail** | [`command_center_web_app/src/components/dashboard/CommandCenterDashboard.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/components/dashboard/CommandCenterDashboard.tsx) | **Modify** (add `Archive` icon button with hover tooltip & badge to left rail, keyboard shortcut `a`, `IncidentArchiveDialog` integration, and map locate handler) |

---

## 7. Verification & Testing Plan

1. **Backend Unit Tests (`command_center_service`):**
   - Run `./mvnw test -Dtest=CommandCenterServiceTest,SocketIoControllerTest` in `command_center_service` to verify that:
     - Responder-resolved incidents (`status = "RESOLVED"`) and caller-cancelled incidents (`incidentStatus = "CANCELLATION_REQUESTED"`) both populate `resolvedAt` and record their respective `DispatchAssignment` audit entries (`RESOLVED` and `CANCELLED`).
     - Post-incident operator notes added via `triageOverride` on a `RESOLVED` incident append to `covertNotesHistory` while keeping `state == RESOLVED`.
2. **Frontend Typecheck, Build & Lint (`command_center_web_app`):**
   - Run `npm run build && npm run lint` in `command_center_web_app` to verify zero TypeScript or ESLint errors.
3. **Interactive UI & Accessibility Verification:**
   - Hover over the new **Incident Archive** icon in the left navigation rail and verify the contextual tooltip text and archived count badge appear.
   - Click the icon (or press `A`) to launch the closeable **Incident Archive** dialog; verify closing via the `X` button, backdrop click, and `Escape` key.
   - Verify searching by victim name, order ID, incident ID, address, responder callsign, tactical flag, and operator note.
   - Verify filtering by **All Archived**, **Responder Completed**, **Cancelled (Safe PIN)**, **Duress 9999**, and **P1 Critical**, and sorting by **Recently Closed**, **Oldest Closed**, **Recently Reported**, **Highest Severity**, **Longest Duration**, and **Fastest Duration**.
   - Verify inspecting an archived incident's SLA phase breakdown, reconstructed event timeline, GPS breadcrumb trail metrics, after-action note submission, and **"Locate on Tactical Map"** camera focus.
