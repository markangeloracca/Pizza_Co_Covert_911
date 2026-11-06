# Technical Implementation Plan: Live Caller GPS Location Sharing (`order_app` → `api-gateway` → `live_location_service` → Kafka → `command_center_service` → `command_center_web_app`)

## 1. Purpose & Architectural Role

When an individual in danger places a covert order in [`order_app`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/order_app/README.md), they may not stay stationary at the initial checkout coordinates—for example, if they are fleeing a domestic disturbance, being transported against their will (`UNLAWFUL_CONFINEMENT_OR_STALKING`), or moving between rooms/buildings while responders are en route.

Previously, caller coordinates were captured only once at checkout (`POST /api/v1/order` via `order_service`). This plan introduces a dedicated microservice, **`live_location_service`** (Port `8087`, package `com.pizzaco.livelocation`), so that:

1. **`order_app` streams live GPS fixes covertly** while an order (incident) is active, sending periodic location pings through [`api-gateway`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/api-gateway/src/main/resources/application.yml) (`:8080`) to `live_location_service` (`:8087`) rather than coupling high-frequency telemetry to `order_service` (`:8082`).
2. **`live_location_service` validates, persists, and publishes** each caller location update to a dedicated log-compacted Kafka topic (`callers.location-updated`, keyed by `userId`).
3. **`command_center_service` (`:8084`) consumes `callers.location-updated`**, correlates the `userId` (`victimId`) with the caller's open (non-`RESOLVED`) `Incident`, updates the incident's live `coordinates` and `locationHistory` trail, re-notifies the assigned responder if the caller has moved significantly, and broadcasts real-time Socket.IO events (`incident:location-updated` and `incident:updated`).
4. **`command_center_web_app` (`:5173`) tracks the caller in real time** on the MapLibre GL dispatch canvas—animating the incident pin to the latest GPS fix, rendering a breadcrumb movement trail and accuracy radius ring from initial report to current position, updating the dispatch route vector line, and停止 (halting) live tracking automatically once the incident reaches `RESOLVED` (or verified safe `CANCELLED`).

```
┌────────────────────────────────────────────────────────────────────────────┐
│ order_app (:8085 · Expo React Native / Web)                                │
│ • Covert hook `useOrderLiveLocation(orderId, active)`                      │
│ • Streams GPS fixes while order status is active (< DELIVERED / CANCELLED) │
│ • Neutral delivery-optimization framing; silent failure handling           │
└─────────────────────────────────────┬──────────────────────────────────────┘
                                      │ 1. POST /api/v1/locations/ping
                                      │    Authorization: Bearer <Customer JWT>
                                      ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ api-gateway (Port 8080)                                                    │
│ • Validates Keycloak JWT & strips client-supplied X-User-* headers         │
│ • Injects verified `X-User-Id` (e.g. customer1) via JwtIdentityHeaderFilter│
│ • Routes `/api/v1/locations/**` ──> `live_location_service` (:8087)        │
└─────────────────────────────────────┬──────────────────────────────────────┘
                                      │ 2. Forwarded with verified X-User-Id
                                      ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ live_location_service (Port 8087 · NEW Microservice)                       │
│ • Validates coordinate bounds, accuracy, and rate/distance thresholds      │
│ • Persists latest fix & throttled breadcrumb in `live_location_db`         │
│ • Publishes `CallerLocationUpdatedEvent` to Kafka topic                    │
│   `callers.location-updated` (key = userId, cleanup.policy = compact)      │
└─────────────────────────────────────┬──────────────────────────────────────┘
                                      │ 3. Kafka: `callers.location-updated`
                                      │    (key = userId / victimId)
                                      ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ command_center_service (Port 8084)                                         │
│ • `CallerLocationConsumer` consumes `callers.location-updated`             │
│ • Finds open Incident for `victimId` (ignores if no open incident or       │
│   if state == RESOLVED)                                                    │
│ • Updates `Incident.coordinates`, appends to `locationHistory`,            │
│   recalculates Haversine distance, & republishes `dispatches.assigned`     │
│   if caller moved >= 50m while a responder is assigned                     │
│ • Broadcasts `incident:location-updated` & `incident:updated` via Socket.IO│
└─────────────────────────────────────┬──────────────────────────────────────┘
                                      │ 4. Socket.IO Real-Time Push
                                      ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ command_center_web_app (Port 5173 · MapLibre GL v6)                        │
│ • Smoothly moves the active `.cc-pin` marker to the caller's live GPS      │
│ • Renders caller breadcrumb trail (`caller-trail-layer`) & accuracy circle │
│ • Dynamically updates responder-to-victim dashed vector line & distance    │
│ • Displays "LIVE GPS" telemetry badge in Queue & Triage Dialog while open  │
└────────────────────────────────────────────────────────────────────────────┘
```

### Core Architectural & Design Rules (from [`CLAUDE.md`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/CLAUDE.md))

1. **Strict Covertness on the Phone (`order_app`):**
   - No UI text, permission prompt, network path, or console log may mention emergencies, victims, incidents, or tracking.
   - The endpoint path (`/api/v1/locations/ping` or `/api/v1/delivery-location`) and payload use ordinary pizza delivery terminology (e.g., `"Meet-at-door live delivery pin"`).
   - Network or GPS errors during background pings are swallowed silently—never surface an error toast or alert for a failed location ping.
2. **Service Boundaries & Separation of Concerns:**
   - `order_service` (`:8082`) remains strictly responsible for menu catalog, order placement, order modifications/cancellations, and the pizza status tracker.
   - `live_location_service` (`:8087`) owns high-frequency caller GPS ingestion and its own PostgreSQL database (`live_location_db`), preventing GPS write amplification on `order_db`.
   - Services communicate exclusively via Kafka (`callers.location-updated`); `live_location_service` never calls `command_center_service` or `order_service` over HTTP.
3. **Active-Incident Scoping:**
   - `order_app` only streams GPS while the order is in an active, non-terminal state (`ORDER_CONFIRMED`, `PREPARING_IN_KITCHEN`, `IN_THE_OVEN`, `OUT_FOR_DELIVERY`) and stops immediately on `DELIVERED` or `ORDER_CANCELLED` *(Exception: if the customer entered the duress code `9999`, see §3.2 for covert post-duress continuation)*.
   - `command_center_service` only applies incoming `callers.location-updated` events to **open** incidents (`IncidentState.isOpen() == true`, i.e., `state != RESOLVED`). Once an incident is `RESOLVED`, incoming late pings for that order/user are ignored.
4. **Privacy-Safe Logging:**
   - Never log latitude, longitude, accuracy, or street addresses in application logs (`INFO`/`WARN`/`ERROR`). Log only `eventId`, `userId`, `orderId`, and `incidentId`.

---

## 2. Kafka Topic & Event Schema Specification

### 2.1 New Kafka Topic

Following the `<entity-plural>.<past-tense-event>` naming convention in [`CLAUDE.md`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/CLAUDE.md#L101-L109) and [`kafka_implementation_plan.md`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/documentation/implementation_plans/kafka_implementation_plan.md):

| Topic Name | Partitions | Replication Factor | Cleanup Policy | Message Key | Producer | Consumer (`group-id`) | Purpose |
| :--- | :---: | :---: | :---: | :--- | :--- | :--- | :--- |
| `callers.location-updated` | `3` | `1` | `compact` | `userId` (`victimId`) | `live_location_service` | `command_center_service` (`command-center-dispatch-group`) | Streams real-time GPS fixes from `order_app` users with an active order. Keyed by `userId` so updates for the same caller arrive in strict chronological order on the same partition as `incidents.decoded`. |

> [!NOTE]
> **Why `cleanup.policy=compact` and `key=userId`?**
> Matching `responders.presence-updated`, log compaction ensures Kafka retains at least the latest known GPS fix per caller while bounding broker disk usage under high-frequency mobile pings. Keying by `userId` (`victimId`) guarantees ordered processing per victim.

### 2.2 `callers.location-updated` Event Payload

```json
{
  "eventId": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "eventType": "callers.location-updated",
  "occurredAt": "2026-11-05T22:40:12.410Z",
  "userId": "customer1",
  "orderId": "8f14e45fceea167a5a36dedd4bea2543",
  "coordinates": {
    "lat": 51.04532,
    "lng": -114.06301,
    "accuracyMeters": 6.4,
    "headingDegrees": 84.0,
    "speedMetersPerSecond": 1.35,
    "capturedAt": "2026-11-05T22:40:12.100Z"
  }
}
```

---

## 3. End-to-End Lifecycle & State Behavior

### 3.1 When Live Location Sharing Starts and Stops

```mermaid
sequenceDiagram
    autonumber
    participant App as order_app (:8085)
    participant GW as api-gateway (:8080)
    participant LLS as live_location_service (:8087)
    participant K as Kafka (callers.location-updated)
    participant CCS as command_center_service (:8084)
    participant Web as command_center_web_app (:5173)

    Note over App,Web: Incident is active (NEW / TRIAGED / NEEDS_REVIEW / AWAITING_RESPONDER / DISPATCHED / ACCEPTED / EN_ROUTE / ON_SCENE)
    loop Every 5s or >= 10m movement while Order is active
        App->>GW: POST /api/v1/locations/ping { orderId, latitude, longitude, accuracy, heading, speed, capturedAt }
        GW->>GW: Verify Keycloak JWT & inject X-User-Id
        GW->>LLS: POST /api/v1/locations/ping (X-User-Id: customer1)
        LLS->>LLS: Validate & persist to live_location_db
        LLS->>K: Produce callers.location-updated (key = customer1)
        LLS-->>App: 202 Accepted { "status": "RECORDED" }
        K->>CCS: Consume CallerLocationUpdatedEvent
        CCS->>CCS: Match open Incident by victimId (and/or sourceOrderId)
        CCS->>CCS: Update Incident.coordinates & append to locationHistory
        CCS->>Web: Socket.IO emit("incident:location-updated", payload)
        Web->>Web: Animate Incident Pin, update breadcrumb trail & responder vector line
    end

    Note over App,Web: Responder resolves incident (or caller cancels with verified Safe PIN)
    CCS->>CCS: Incident transitions to RESOLVED
    App->>GW: GET /api/v1/order-status (returns DELIVERED or ORDER_CANCELLED)
    App->>App: Stop GPS watcher (unless Duress PIN 9999 was entered in current session)
    CCS->>CCS: Ignore any late callers.location-updated events for RESOLVED incident
```

### 3.2 Handling Duress Cancellation (`9999`) vs. Genuine Cancellation

- **Genuine Safe PIN Cancellation / Normal Delivery (`DELIVERED`):**
  - `command_center_service` transitions the incident to `RESOLVED`.
  - Even if `order_app` sends a final in-flight ping before unmounting, `command_center_service` checks `incident.state().isOpen()` (`state != RESOLVED`) and drops the update.
- **Coerced Duress Cancellation (`9999`):**
  - Remember from [`CLAUDE.md`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/CLAUDE.md#L185) and [`project_apps_and_services_documentation.md`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/documentation/implementation_plans/project_apps_and_services_documentation.md#L139) that when a victim enters `9999`, `order_service` returns `ORDER_CANCELLED` to the screen so an abuser watching the phone sees a cancelled order, while `command_center_service` escalates the incident to `PRIORITY_1_CRITICAL_IMMEDIATE`.
  - To keep tracking the victim while the app remains open in the foreground/background without giving away the cover story, the live-location hook in `order_app` is mounted at the **root authenticated layout level** (`src/app/_layout.tsx`) rather than only inside `confirmation.tsx`, and continues quietly pinging for a configurable grace window (e.g., 30 minutes after an order is placed/cancelled while the app is open) **without any UI indicator**. Because `command_center_service` is the authority on whether the incident is actually open (`state != RESOLVED`), genuine cancellations are ignored at the command center while duress escalations continue updating the dispatcher's map in real time!

---

## 4. Component-by-Component Implementation Plan

### 4.1 Infrastructure (`infra/` & `start-all.sh`)

#### 1. `infra/docker-compose.yml` (`kafka-init`)
Update [infra/docker-compose.yml](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/infra/docker-compose.yml#L65-L72) to provision `callers.location-updated` alongside the existing topics:
```sh
create orders.placed
create orders.placed.dlq
create incidents.decoded
create incidents.decoded.dlq
create responders.presence-updated --config cleanup.policy=compact
create callers.location-updated --config cleanup.policy=compact
create dispatches.assigned
create dispatches.status-changed
```

#### 2. `infra/postgres/init-db.sql` & `start-all.sh`
Add `live_location_db` to PostgreSQL initialization in [infra/postgres/init-db.sql](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/infra/postgres/init-db.sql) and `ensure_postgres_databases()` in [start-all.sh](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/start-all.sh#L106-L117):
- Database: `live_location_db`
- Service startup in `start-all.sh`: launch `live_location_service` on port **`8087`** and wait for `http://localhost:8087/actuator/health`.

---

### 4.2 New Microservice: `live_location_service` (Port `8087`)

Create a new Spring Boot 3.4.3 microservice at `live_location_service/` modeled on [`responder_service`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/responder_service/pom.xml).

#### Directory Structure
```text
live_location_service/
├── pom.xml
├── src/main/resources/
│   ├── application.yml
│   └── db/migration/
│       └── V1__create_live_location_tables.sql
└── src/main/java/com/pizzaco/livelocation/
    ├── LiveLocationServiceApplication.java
    ├── config/
    │   ├── LiveLocationExceptionHandler.java   # Neutral pizza-delivery error messages (400/401/503)
    │   └── OpenApiConfig.java                  # Swagger UI at :8087/swagger-ui.html
    ├── controller/
    │   └── LiveLocationController.java         # POST /api/v1/locations/ping, GET /api/v1/locations/orders/{orderId}/latest
    ├── messaging/
    │   ├── CallerLocationEventPublisher.java   # Port interface (DIP)
    │   ├── LiveLocationKafkaProducer.java      # Publishes to callers.location-updated (key = userId)
    │   └── EventRelayException.java
    ├── model/
    │   └── LiveLocationModels.java             # LocationPingRequest, LocationPingAck, CallerLocationUpdatedEvent, CoordinatesPayload
    ├── repository/
    │   └── CallerLocationRepository.java       # NamedParameterJdbcTemplate persistence for latest fix & history
    └── service/
        ├── LiveLocationOperations.java         # Port interface
        └── LiveLocationService.java            # Coordinate validation, deduplication/throttling, persistence & Kafka relay
```

#### Database Schema (`V1__create_live_location_tables.sql`)
```sql
CREATE TABLE caller_latest_locations (
    user_id               TEXT PRIMARY KEY,
    order_id              TEXT,
    lat                   DOUBLE PRECISION NOT NULL,
    lng                   DOUBLE PRECISION NOT NULL,
    accuracy_meters       DOUBLE PRECISION,
    heading_degrees       DOUBLE PRECISION,
    speed_mps             DOUBLE PRECISION,
    captured_at           TIMESTAMPTZ NOT NULL,
    updated_at            TIMESTAMPTZ NOT NULL
);

CREATE TABLE caller_location_history (
    id                    BIGSERIAL PRIMARY KEY,
    event_id              TEXT NOT NULL UNIQUE,
    user_id               TEXT NOT NULL,
    order_id              TEXT,
    lat                   DOUBLE PRECISION NOT NULL,
    lng                   DOUBLE PRECISION NOT NULL,
    accuracy_meters       DOUBLE PRECISION,
    heading_degrees       DOUBLE PRECISION,
    speed_mps             DOUBLE PRECISION,
    captured_at           TIMESTAMPTZ NOT NULL,
    recorded_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_caller_location_history_user_time
    ON caller_location_history (user_id, captured_at DESC);
CREATE INDEX idx_caller_location_history_order_time
    ON caller_location_history (order_id, captured_at DESC);
```

#### REST Contract (`LiveLocationController.java`)
- **`POST /api/v1/locations/ping`**
  - **Headers (injected by `api-gateway`):** `X-User-Id` (required; falls back to `"anonymous-customer"` only in unauthenticated local dev if gateway auth is disabled for customers).
  - **Request Body (`LocationPingRequest`):**
    ```json
    {
      "orderId": "8f14e45fceea167a5a36dedd4bea2543",
      "latitude": 51.04532,
      "longitude": -114.06301,
      "accuracy": 6.4,
      "heading": 84.0,
      "speed": 1.35,
      "capturedAt": "2026-11-05T22:40:12.100Z"
    }
    ```
  - **Validation Rules:**
    - `latitude` must be in `[-90.0, 90.0]`, `longitude` in `[-180.0, 180.0]`.
    - Rejects null/NaN coordinates with `400 Bad Request` using neutral wording (`"Unable to update delivery pin coordinates."`).
  - **Response (`202 Accepted`):**
    ```json
    {
      "status": "RECORDED",
      "updatedAt": "2026-11-05T22:40:12.410Z"
    }
    ```

---

### 4.3 API Gateway (`api-gateway` · Port `8080`)

#### 1. Route Configuration ([`api-gateway/src/main/resources/application.yml`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/api-gateway/src/main/resources/application.yml#L68-L91))
Add a route for `live_location_service`:
```yaml
        # Live Location Service (port 8087) - Customer Live Delivery / GPS Telemetry Endpoints
        - id: live-location-service
          uri: ${LIVE_LOCATION_SERVICE_URL:http://localhost:8087}
          predicates:
            - Path=/api/v1/locations,/api/v1/locations/**
```

#### 2. Security & Identity Relay ([`SecurityConfig.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/api-gateway/src/main/java/com/pizzaco/apigateway/config/SecurityConfig.java) & [`JwtIdentityHeaderFilter.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/api-gateway/src/main/java/com/pizzaco/apigateway/config/JwtIdentityHeaderFilter.java))
- `JwtIdentityHeaderFilter` already runs globally on every request with a valid Bearer JWT and injects `X-User-Id` (`preferred_username`, e.g., `customer1`).
- In `SecurityConfig.java`, `/api/v1/locations/**` follows the same customer access policy as `/api/v1/order/**` (accepting authenticated `ROLE_CUSTOMER` tokens and injecting `X-User-Id`).

---

### 4.4 Order App (`order_app` · Port `8085`)

#### 1. New API Port & HTTP Service
- **[`order_app/src/api/types.ts`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/order_app/src/api/types.ts)**: Add `LiveLocationPing` and `LiveLocationService`:
  ```typescript
  export interface LiveLocationPing {
    orderId: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    heading?: number | null;
    speed?: number | null;
    capturedAt: string;
  }

  export interface LiveLocationService {
    /** Quietly sends a delivery coordinate update; never throws to UI. */
    sendLocationPing(ping: LiveLocationPing, signal?: AbortSignal): Promise<void>;
  }
  ```
- **`order_app/src/api/http/HttpLiveLocationService.ts` *(NEW)*:**
  - Calls `http.post('/locations/ping', ping, { signal })` and catches any network/timeout error silently so covertness is never compromised.
- **[`order_app/src/api/index.ts`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/order_app/src/api/index.ts)**: Export `export const liveLocationService: LiveLocationService = new HttpLiveLocationService();`.

#### 2. Active Order Tracking Store & Covert GPS Watcher Hook
- **`order_app/src/store/activeOrderLocation.ts` *(NEW)*:**
  - Lightweight Zustand store tracking `{ activeOrderId: string | null, trackingUntilMs: number | null }`.
  - When `placeOrder` succeeds in [`checkout.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/order_app/src/app/checkout.tsx) or an active order is viewed in [`confirmation.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/order_app/src/app/confirmation.tsx) / [`order/[id].tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/order_app/src/app/order/%5Bid%5D.tsx), `startTrackingOrder(orderId)` registers the order.
  - When `getOrderStatus` returns `DELIVERED`, `stopTrackingOrder()` clears the state.
  - When `cancelOrder` is called in `order/[id].tsx`, the app does **not** know whether the user typed their safe PIN or `9999` (covertness rule). Therefore, `order_app` keeps `trackingUntilMs` active in the background while the app stays open; `command_center_service` automatically ignores the pings if the incident was genuinely cancelled (`RESOLVED`), or uses them if `9999` escalated the incident!
- **`order_app/src/hooks/use-live-order-location.ts` *(NEW)*:**
  - Mounted in [`src/app/_layout.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/order_app/src/app/_layout.tsx) so location sharing continues seamlessly even if the user navigates from `/confirmation` back to `/menu` or `/orders`.
  - Checks `Location.getForegroundPermissionsAsync()` first (already granted during checkout's `LocationPicker`). If granted:
    - **Native (iOS / Android):** Uses `Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 10 }, callback)`.
    - **Web (`Platform.OS === 'web'`):** Uses `Location.watchPositionAsync` / `navigator.geolocation.watchPosition` coupled with a 10-second heartbeat timer so web demos also stream continuous updates.
  - Deduplicates/throttles so it sends at most once every `4000 ms` unless the user has moved `>= 8 meters`, and immediately sends an initial fix when tracking begins.

---

### 4.5 Command Center Service (`command_center_service` · Port `8084`)

#### 1. Kafka Event & Domain Model Updates
- **[`KafkaEvents.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/model/KafkaEvents.java)**:
  - Add `CallerLocationUpdatedEvent`:
    ```java
    public record CallerLocationUpdatedEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String userId,
        String orderId,
        CallerCoordinates coordinates
    ) {}

    public record CallerCoordinates(
        Double lat,
        Double lng,
        Double accuracyMeters,
        Double headingDegrees,
        Double speedMetersPerSecond,
        Instant capturedAt
    ) {}
    ```
- **[`DomainModels.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/model/DomainModels.java)**:
  - Add `LocationBreadcrumb`:
    ```java
    public record LocationBreadcrumb(
        Double lat,
        Double lng,
        Double accuracyMeters,
        Instant capturedAt
    ) {}
    ```
  - Extend `Incident` (or provide backward-compatible accessor + JSON column `location_history`) with `List<LocationBreadcrumb> locationHistory` (bounded to the last 50 points to keep payloads compact) and `Instant lastLocationUpdateAt`.
  - Add `IncidentLocationUpdatedPayload` for lightweight Socket.IO broadcasts:
    ```java
    public record IncidentLocationUpdatedPayload(
        String incidentId,
        String victimId,
        String sourceOrderId,
        Coordinates coordinates,
        List<LocationBreadcrumb> locationHistory,
        Instant updatedAt
    ) {}
    ```

#### 2. Database Migration (`V2__add_incident_location_history.sql`)
Add a new Flyway migration in `command_center_service/src/main/resources/db/migration/V2__add_incident_location_history.sql`:
```sql
ALTER TABLE incidents
    ADD COLUMN IF NOT EXISTS location_history JSONB NOT NULL DEFAULT '[]'::jsonb;
```
Update [`IncidentRepository.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/repository/IncidentRepository.java) to persist and read `location_history`.

#### 3. Kafka Consumer & Config
- **[`application.yml`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/resources/application.yml)**:
  - Add `callers-location-updated: callers.location-updated` under `app.kafka.topics`.
- **[`KafkaConfig.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/config/KafkaConfig.java)**:
  - Add `@Bean public ConcurrentKafkaListenerContainerFactory<String, CallerLocationUpdatedEvent> callerLocationListenerContainerFactory(CommonErrorHandler kafkaErrorHandler)`.
- **`CallerLocationConsumer.java` *(NEW in `messaging/`)*:**
  - Listens to `${app.kafka.topics.callers-location-updated:callers.location-updated}` with `groupId = command-center-dispatch-group`.
  - Deduplicates on `event.eventId()` (matching [`ResponderPresenceConsumer.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/ResponderPresenceConsumer.java)) and delegates to `CallerLocationProcessor.handleCallerLocationUpdated(event)`.

#### 4. Business Logic in [`CommandCenterService.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/service/CommandCenterService.java)
Implement `CallerLocationProcessor`:
1. **Locate Active Incident:**
   - Look up an open incident (`inc.state().isOpen()`, i.e. `state != RESOLVED`) matching `event.userId()` (`victimId`), or fallback to matching `inc.sourceOrderId().equals(event.orderId())` if still open.
   - If no open incident exists (or the incident is already `RESOLVED`), ignore the event and return `Optional.empty()`.
2. **Update Coordinates & Breadcrumb Trail:**
   - Convert `event.coordinates()` to `Coordinates(lat, lng, accuracyMeters, capturedAt)`.
   - Append a new `LocationBreadcrumb` to `incident.locationHistory()` if it is the first point or if the caller moved `>= 5 meters` from the previous breadcrumb (capping the list at 50 entries).
   - Persist the updated `Incident` via `incidentRepository.save(updated)`.
3. **Significant Movement Re-Dispatch Notification:**
   - If `updated.assignedResponderId() != null`, compute Haversine distance between the previous coordinates and the new coordinates. If the caller moved `>= 50 meters` (`0.05 km`), republish `dispatches.assigned` so `responder_service` pushes `dispatch:updated` with the victim's new coordinates to `responder_web_app` as well.
4. **Real-Time Socket.IO Broadcast:**
   - Call `realtimeBroadcaster.broadcastIncidentLocationUpdated(payload)` (emits `incident:location-updated`) and `realtimeBroadcaster.broadcastIncidentUpdated(updated)` (emits `incident:updated`).
   - In [`SocketIoRealtimeBroadcaster.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/SocketIoRealtimeBroadcaster.java), log `incident:location-updated` at `DEBUG` level (just like `responder:updated`) to avoid flooding `INFO` logs.

---

### 4.6 Command Center Web App (`command_center_web_app` · Port `5173`)

#### 1. TypeScript Models ([`command_center_web_app/src/types/index.ts`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/types/index.ts))
- Add `LocationBreadcrumb`:
  ```typescript
  export interface LocationBreadcrumb {
    lat: number
    lng: number
    accuracyMeters?: number | null
    capturedAt?: string | null
  }

  export interface IncidentLocationUpdatedEvent {
    incidentId: string
    victimId: string
    sourceOrderId: string
    coordinates: Coordinates
    locationHistory: LocationBreadcrumb[]
    updatedAt: string
  }
  ```
- Add optional `locationHistory?: LocationBreadcrumb[]` to `Incident`.

#### 2. Socket.IO Hook ([`command_center_web_app/src/hooks/useCommandCenterSocket.ts`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/hooks/useCommandCenterSocket.ts))
- Subscribe to `socket.on("incident:location-updated", (payload: IncidentLocationUpdatedEvent) => ...)`.
- In [`CommandCenterDashboard.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/components/dashboard/CommandCenterDashboard.tsx):
  - Handle `onIncidentLocationUpdated` by updating `coordinates`, `locationHistory`, and `updatedAt` of the matching open incident in state **without** firing a noisy toast on every GPS tick (unlike `handleIncidentUpsert`, which only toasts on state, priority, flags, notes, or assignment changes).

#### 3. MapLibre GL Live Tracking ([`command_center_web_app/src/components/map/DispatchMap.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/components/map/DispatchMap.tsx))
1. **In-Place Marker Position Updates (No DOM Thrashing):**
   - Currently, the `useEffect` in `DispatchMap.tsx` (lines 493–522) destroys and recreates all HTML markers whenever `incidents` changes. Refactor marker synchronization so existing `Marker` instances are updated in place via `marker.setLngLat([inc.coordinates.lng, inc.coordinates.lat])` and only created/removed when incident IDs enter or leave the list. This yields smooth 60fps pin movement without restarting CSS pulse animations or losing hover state.
2. **Caller Movement Breadcrumb Trail Layer (`caller-trails-source` / `caller-trails-layer`):**
   - Add a GeoJSON `LineString` & vertex `Point` source rendering the `locationHistory` path for active (`state !== "RESOLVED"`) incidents that have `>= 2` breadcrumbs, styled as a high-contrast cyan/amber dotted trajectory trail from the caller's initial checkout location to their current live position.
3. **Live GPS Accuracy Ring & Badge:**
   - When an active incident has received a `capturedAt` fix within the last 30 seconds, display a subtle `LIVE GPS` indicator badge on the card in [`IncidentQueuePanel.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/components/incident/IncidentQueuePanel.tsx) and inside the **Subject & Location Intelligence** panel of [`IncidentDialog.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/components/incident/IncidentDialog.tsx) (showing live coordinates, accuracy `±Xm`, breadcrumb count, and time since last fix, plus a **"Follow Caller on Map"** toggle button).
4. **Automatic Stop on Resolution:**
   - As soon as an incident transitions to `RESOLVED`, its breadcrumb trail and live indicator are hidden from the active map view, and camera follow (if enabled for that incident) disengages.

---

## 5. Step-by-Step Implementation Checklist

| Step | Component | Key Files to Create / Modify |
| :-: | :--- | :--- |
| **1** | **Infrastructure & Topic Init** | • Modify [`infra/docker-compose.yml`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/infra/docker-compose.yml) to create `callers.location-updated` (`--config cleanup.policy=compact`)<br>• Modify [`infra/postgres/init-db.sql`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/infra/postgres/init-db.sql) and [`start-all.sh`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/start-all.sh) to provision `live_location_db` and launch `live_location_service` on `:8087` |
| **2** | **`live_location_service` (`:8087`)** | • Create `live_location_service/pom.xml` & `src/main/resources/application.yml`<br>• Create `V1__create_live_location_tables.sql`<br>• Create `LiveLocationModels.java`, `CallerLocationRepository.java`, `LiveLocationKafkaProducer.java`, `LiveLocationService.java`, and `LiveLocationController.java`<br>• Add unit & controller tests (`LiveLocationServiceTest`, `LiveLocationControllerTest`) |
| **3** | **`api-gateway` (`:8080`)** | • Modify [`api-gateway/src/main/resources/application.yml`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/api-gateway/src/main/resources/application.yml) to route `/api/v1/locations/**` to `http://localhost:8087` |
| **4** | **`command_center_service` (`:8084`)** | • Add `V2__add_incident_location_history.sql`<br>• Update [`KafkaEvents.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/model/KafkaEvents.java), [`DomainModels.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/model/DomainModels.java), and [`IncidentRepository.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/repository/IncidentRepository.java)<br>• Add `CallerLocationProcessor.java` & `CallerLocationConsumer.java`<br>• Update [`KafkaConfig.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/config/KafkaConfig.java), [`RealtimeEventBroadcaster.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/RealtimeEventBroadcaster.java), [`SocketIoRealtimeBroadcaster.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/messaging/SocketIoRealtimeBroadcaster.java), and [`CommandCenterService.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/main/java/com/pizzaco/commandcenter/service/CommandCenterService.java)<br>• Add unit tests in [`CommandCenterServiceTest.java`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_service/src/test/java/com/pizzaco/commandcenter/service/CommandCenterServiceTest.java) |
| **5** | **`order_app` (`:8085`)** | • Create `src/api/http/HttpLiveLocationService.ts`, `src/store/activeOrderLocation.ts`, and `src/hooks/use-live-order-location.ts`<br>• Wire `useLiveOrderLocation()` into [`src/app/_layout.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/order_app/src/app/_layout.tsx) and trigger start/stop in [`checkout.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/order_app/src/app/checkout.tsx), [`confirmation.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/order_app/src/app/confirmation.tsx), and [`order/[id].tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/order_app/src/app/order/%5Bid%5D.tsx) |
| **6** | **`command_center_web_app` (`:5173`)** | • Update [`src/types/index.ts`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/types/index.ts) and [`src/hooks/useCommandCenterSocket.ts`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/hooks/useCommandCenterSocket.ts) for `incident:location-updated`<br>• Update [`DispatchMap.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/components/map/DispatchMap.tsx) for smooth in-place marker movement and caller breadcrumb trails<br>• Update [`CommandCenterDashboard.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/components/dashboard/CommandCenterDashboard.tsx), [`IncidentQueuePanel.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/components/incident/IncidentQueuePanel.tsx), and [`IncidentDialog.tsx`](file:///Users/admin/Developer/projects/Pizza_Co_MonoRepo/command_center_web_app/src/components/incident/IncidentDialog.tsx) with live GPS telemetry indicators |

---

## 6. Verification & Testing Strategy

1. **Unit & Slice Tests (`live_location_service` & `command_center_service`):**
   - Verify `LiveLocationService` rejects out-of-range coordinates (`400`), persists valid fixes, and publishes `CallerLocationUpdatedEvent` keyed by `userId`.
   - Verify `CommandCenterService.handleCallerLocationUpdated`:
     - Updates `coordinates` and `locationHistory` when the caller has an open incident (`TRIAGED`, `DISPATCHED`, `EN_ROUTE`, etc.).
     - Ignores updates when the incident is `RESOLVED` or when no open incident exists for `userId`.
     - Republishes `dispatches.assigned` when the caller moves `>= 50m` while a responder is assigned.
     - Broadcasts `incident:location-updated` over Socket.IO.
2. **Frontend Build & Lint Verification:**
   - Run `cd command_center_web_app && npm run build && npm run lint`.
   - Run `cd order_app && npx tsc --noEmit`.
3. **End-to-End Live Tracking Flow:**
   - Place an order in `order_app` (`:8085`) as `customer1`.
   - Observe `order_app` posting periodic pings to `POST http://localhost:8080/api/v1/locations/ping`.
   - Verify in Kafka UI (`:8090`) that `callers.location-updated` receives compacted events keyed by `customer1`.
   - Observe in `command_center_web_app` (`:5173`) the incident pin moving smoothly across Calgary with a breadcrumb trail and live GPS timestamp until the responder marks the incident `RESOLVED`.
