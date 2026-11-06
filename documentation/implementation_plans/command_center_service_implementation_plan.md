# Technical Implementation Plan: Command Center Service (`command_center_service`)

## 1. Purpose & Architectural Role

`command_center_service` (Port `8084`, package `com.pizzaco.commandcenter`) is the central incident lifecycle, triage, and responder dispatch microservice in the Pizza Co. architecture.

```
┌────────────────────────────────┐
│ order_incident_adapter_service │
│ (Port 8083)                    │
└───────────────┬────────────────┘
                │ produce: incidents.decoded (key = victimId)
                ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ command_center_service (Port 8084)                                        │
│ • Consumes `incidents.decoded` (group: command-center-dispatch-group)     │
│ • Consumes `responders.presence-updated` (log-compacted responder pool)   │
│ • Consumes `dispatches.status-changed` (ACCEPTED/DECLINED/EN_ROUTE/...)   │
│ • Manages Incident Lifecycle & Responder State Machines                   │
│ • Computes Haversine nearest-responder matching & acknowledgment timeouts │
│ • Publishes `dispatches.assigned` (key = incidentId)                      │
│ • Routes poison-pill / failed records to `incidents.decoded.dlq`          │
│ • Serves REST API (`/api/v1/dispatch/**`) & Socket.IO real-time events    │
│   to `command_center_web_app`                                             │
└───────────────┬───────────────────────────────────────────▲───────────────┘
                │ produce: dispatches.assigned              │ produce:
                ▼                                           │ • responders.presence-updated
┌────────────────────────────────┐                          │ • dispatches.status-changed
│ order_service (Port 8082)      │ ─────────────────────────┘
└────────────────────────────────┘
```

### Core Architectural Rules (from `CLAUDE.md`)

1. **Zero Pizza Terminology Inside Command Center:** `command_center_service` operates purely on decoded emergency concepts (`incidentCategory`, `priorityLevel`, `suspectStatus`, `tacticalFlags`, `incidentStatus`). Raw menu codes never enter this service except inside `unrecognized[]` for human operator inspection.
2. **Never Drop an Incident:** Unclassified or partially unrecognized orders (`UNCLASSIFIED_SILENT_ALARM` or non-empty `unrecognized[]`) are flagged in state `NEEDS_REVIEW` for a dispatcher on `command_center_web_app`, while remaining eligible for automatic responder dispatch.
3. **Coerced Cancellations Always Escalate:** An `incidents.decoded` event with `incidentStatus = COERCION_DURESS_ESCALATION` never closes an incident; it escalates the victim's open incident to `PRIORITY_1_CRITICAL_IMMEDIATE` and re-notifies the assigned responder.
4. **Per-Victim Situation Updates:** Because `orders.placed` and `incidents.decoded` are keyed by `userId` (`victimId`), follow-up orders or modifications from a user with an open (non-`RESOLVED`) incident are merged into the existing incident rather than opening a duplicate incident.
5. **Privacy-Safe Structured Logging:** Log alerts (`WARN` for `PRIORITY_1_CRITICAL_IMMEDIATE`, `INFO` otherwise) include only IDs (`incidentId`, `sourceOrderId`, `victimId`, `responderId`) and decoded enums (`incidentCategory`, `priorityLevel`, `suspectStatus`, `tacticalFlags`). Never log victim names, phone numbers, GPS coordinates, or home addresses.

---

## 2. Domain State Machines

### 2.1 Incident Lifecycle State Machine (`IncidentState`)

```
                    ┌──────────────────┐
                    │       NEW        │
                    └────────┬─────────┘
                             │
              ┌──────────────┴──────────────┐
              │ (clean decode)              │ (UNCLASSIFIED_SILENT_ALARM or unrecognized != empty)
              ▼                             ▼
     ┌─────────────────┐           ┌─────────────────┐
     │     TRIAGED     │           │  NEEDS_REVIEW   │
     └────────┬────────┘           └────────┬────────┘
              └──────────────┬──────────────┘
                             │
        ┌────────────────────┴────────────────────┐
        │ (AVAILABLE responder found)             │ (No AVAILABLE responder)
        ▼                                         ▼
┌───────────────┐   decline / timeout    ┌────────────────────┐
│  DISPATCHED   │ ─────────────────────> │ AWAITING_RESPONDER │
└───────┬───────┘ <───────────────────── └────────────────────┘
        │           responder goes on duty
        │ (ACCEPTED)
        ▼
┌───────────────┐
│   ACCEPTED    │
└───────┬───────┘
        │ (EN_ROUTE)
        ▼
┌───────────────┐
│   EN_ROUTE    │
└───────┬───────┘
        │ (ON_SCENE)
        ▼
┌───────────────┐
│   ON_SCENE    │
└───────┬───────┘
        │ (RESOLVED)
        ▼
┌───────────────┐
│   RESOLVED    │
└───────────────┘
```

### 2.2 Responder State Machine (`ResponderState`)

| State | Meaning | Transitions |
| :--- | :--- | :--- |
| **`OFF_DUTY`** | Responder is signed off and excluded from dispatch candidate pool. | → `AVAILABLE` on `responders.presence-updated` (`AVAILABLE`). |
| **`AVAILABLE`** | On duty with known GPS `(lat, lng)` and ready for assignment. | → `RESERVED` when selected for an incident; → `OFF_DUTY` when signing off. |
| **`RESERVED`** | Offered a dispatch (`dispatches.assigned` published), awaiting `ACCEPTED` or `DECLINED`. Cannot be offered a second incident. | → `BUSY` on `ACCEPTED`; → `AVAILABLE` on `DECLINED` or acknowledgment timeout. |
| **`BUSY`** | Actively handling an accepted incident (`ACCEPTED`, `EN_ROUTE`, `ON_SCENE`). | → `AVAILABLE` when the incident reaches `RESOLVED`. |

---

## 3. Event-Driven Processing Matrix

| # | Kafka Topic & Trigger | Handler Method | State & Behavior Changes |
| :-: | :--- | :--- | :--- |
| **1** | `incidents.decoded` (`NEW_REPORT`, no open incident for `victimId`) | `IncidentConsumer.onIncidentDecoded` | Deduplicates `eventId`. Creates `Incident` in `NEW`, transitions to `TRIAGED` (or `NEEDS_REVIEW` if `UNCLASSIFIED_SILENT_ALARM` / `!unrecognized.isEmpty()`), logs structured alert, and runs nearest-responder matching. |
| **2** | `incidents.decoded` (same `victimId` has open incident) | `IncidentLifecycleService.handleDecodedIncident` | Merges new `tacticalFlags`, `unrecognized`, `coordinates`, and `rawCovertNotes` into the open incident. Escalates `priorityLevel` if the update is higher priority. If a responder is already assigned, republishes `dispatches.assigned` with the updated context. |
| **3** | `incidents.decoded` (`COERCION_DURESS_ESCALATION`) | `IncidentLifecycleService.handleDecodedIncident` | Escalates the user's open incident (or opens one if none exists) to `PRIORITY_1_CRITICAL_IMMEDIATE`, appends `COERCION_DURESS_ALERT` flag, sets `needsOperatorReview = true`, and republishes `dispatches.assigned` (or dispatches immediately). |
| **4** | `incidents.decoded` (`CANCELLATION_REQUESTED`) | `IncidentLifecycleService.handleDecodedIncident` | Verified safe PIN cancellation: transitions open incident to `RESOLVED`, frees any assigned `RESERVED`/`BUSY` responder back to `AVAILABLE`, and triggers matching for waiting incidents. |
| **5** | Incident reaches `TRIAGED` / `NEEDS_REVIEW` | `DispatchMatchingService.matchAndDispatch` | Computes Haversine distance to all `AVAILABLE` responders (excluding `declinedResponderIds`). Picks nearest responder → sets responder to `RESERVED`, incident to `DISPATCHED`, and publishes `dispatches.assigned`. If none available → incident moves to `AWAITING_RESPONDER`. |
| **6** | `responders.presence-updated` (`AVAILABLE` + GPS) | `ResponderPresenceConsumer.onPresenceUpdated` | Upserts responder coordinates and marks `AVAILABLE` (if not currently `RESERVED`/`BUSY`). Re-runs matching for any incidents in `AWAITING_RESPONDER` ordered by priority (`PRIORITY_1_CRITICAL_IMMEDIATE` first). |
| **7** | `responders.presence-updated` (`OFF_DUTY`) | `ResponderPresenceConsumer.onPresenceUpdated` | Marks responder `OFF_DUTY`. If responder held an active incident, flags that incident `NEEDS_REVIEW` (`needsOperatorReview = true`), clears `assignedResponderId`, and attempts reassignment to the next nearest `AVAILABLE` responder. |
| **8** | `dispatches.status-changed` (`ACCEPTED`) | `DispatchStatusConsumer.onStatusChanged` | Incident moves `DISPATCHED` → `ACCEPTED`. Responder moves `RESERVED` → `BUSY`. Records `acceptedAt` timestamp. |
| **9** | `dispatches.status-changed` (`DECLINED` or timeout) | `DispatchStatusConsumer.onStatusChanged` | Adds responder to incident's `declinedResponderIds`, returns responder to `AVAILABLE`, and selects next nearest `AVAILABLE` responder (publishing new `dispatches.assigned` or moving incident to `AWAITING_RESPONDER`). |
| **10** | `dispatches.status-changed` (`EN_ROUTE` / `ON_SCENE`) | `DispatchStatusConsumer.onStatusChanged` | Advances incident to `EN_ROUTE` (`enRouteAt`) or `ON_SCENE` (`onSceneAt`). |
| **11** | `dispatches.status-changed` (`RESOLVED`) | `DispatchStatusConsumer.onStatusChanged` | Closes incident (`RESOLVED`, `resolvedAt`), returns responder from `BUSY` → `AVAILABLE`, and triggers matching for any `AWAITING_RESPONDER` incidents. |
| **12** | Malformed JSON or exhausted consumer retries on `incidents.decoded` | `KafkaConfig.kafkaErrorHandler` | `ErrorHandlingDeserializer` + `DefaultErrorHandler` (3 retries, 1s backoff) + `DeadLetterPublishingRecoverer` publishes the record to `incidents.decoded.dlq`. |

---

## 4. Package Structure & Class Design (`com.pizzaco.commandcenter`)

```
command_center_service/src/main/java/com/pizzaco/commandcenter/
├── CommandCenterServiceApplication.java
├── config/
│   ├── KafkaConfig.java                  # DLQ recoverer (-> incidents.decoded.dlq) & multi-topic listener factories
│   └── OpenApiConfig.java                # Swagger UI / OpenAPI 3 configuration (port 8084)
├── controller/
│   ├── DispatchController.java           # REST endpoints (/api/v1/dispatch/**) for command_center_web_app
│   └── SocketIoController.java           # Engine.IO v4 / Socket.IO v4 endpoint (/socket.io) for real-time push
├── messaging/
│   ├── DispatchEventPublisher.java       # Outbound Kafka publisher abstraction
│   ├── CommandCenterKafkaProducer.java   # Publishes dispatches.assigned (keyed by incidentId)
│   ├── RealtimeEventBroadcaster.java     # Outbound Socket.IO real-time broadcaster abstraction
│   ├── SocketIoRealtimeBroadcaster.java  # Engine.IO v4 / Socket.IO v4 session & live event broadcaster
│   ├── IncidentDecodedConsumer.java      # Consumes incidents.decoded (with eventId deduplication)
│   ├── ResponderPresenceConsumer.java    # Consumes responders.presence-updated
│   └── DispatchStatusConsumer.java       # Consumes dispatches.status-changed
├── model/
│   ├── IncidentState.java                # NEW, TRIAGED, NEEDS_REVIEW, AWAITING_RESPONDER, DISPATCHED, ACCEPTED, EN_ROUTE, ON_SCENE, RESOLVED
│   ├── ResponderState.java               # OFF_DUTY, AVAILABLE, RESERVED, BUSY
│   ├── PriorityLevel.java                # PRIORITY_1_CRITICAL_IMMEDIATE, PRIORITY_2_URGENT, PRIORITY_3_LOW
│   ├── IncidentCategory.java             # MEDICAL_EMERGENCY, DOMESTIC_DISTURBANCE, VIOLENT_ASSAULT, UNLAWFUL_CONFINEMENT_OR_STALKING, UNCLASSIFIED_SILENT_ALARM
│   ├── SuspectStatus.java                # SUSPECT_FLED_SCENE, SUSPECT_ON_SCENE_UNARMED, SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER, UNKNOWN
│   ├── IncidentStatus.java               # NEW_REPORT, SITUATION_UPDATE, CANCELLATION_REQUESTED, COERCION_DURESS_ESCALATION
│   ├── KafkaEvents.java                  # IncidentDecodedEvent, ResponderPresenceEvent, DispatchStatusChangedEvent, DispatchAssignedEvent
│   └── DomainModels.java                 # Incident, ResponderUnit, DispatchAssignment, TriageOverrideRequest, ManualAssignRequest
└── service/
    └── CommandCenterService.java         # Incident lifecycle, Haversine nearest-responder matching, triage, and dispatch engine
```

---

## 5. Reference Implementation Code

### 5.1 Enums & Event/Domain Models (`model/`)

#### `IncidentState.java`
```java
package com.pizzaco.commandcenter.model;

public enum IncidentState {
    NEW,
    TRIAGED,
    NEEDS_REVIEW,
    AWAITING_RESPONDER,
    DISPATCHED,
    ACCEPTED,
    EN_ROUTE,
    ON_SCENE,
    RESOLVED;

    public boolean isOpen() {
        return this != RESOLVED;
    }
}
```

#### `ResponderState.java`
```java
package com.pizzaco.commandcenter.model;

public enum ResponderState {
    OFF_DUTY,
    AVAILABLE,
    RESERVED,
    BUSY
}
```

#### `PriorityLevel.java`
```java
package com.pizzaco.commandcenter.model;

public enum PriorityLevel {
    PRIORITY_1_CRITICAL_IMMEDIATE(1),
    PRIORITY_2_URGENT(2),
    PRIORITY_3_LOW(3);

    private final int severityRank;

    PriorityLevel(int severityRank) {
        this.severityRank = severityRank;
    }

    public int severityRank() {
        return severityRank;
    }

    public static PriorityLevel highest(PriorityLevel a, PriorityLevel b) {
        if (a == null) return b != null ? b : PRIORITY_1_CRITICAL_IMMEDIATE;
        if (b == null) return a;
        return a.severityRank <= b.severityRank ? a : b;
    }
}
```

#### `KafkaEvents.java`
```java
package com.pizzaco.commandcenter.model;

import java.time.Instant;
import java.util.List;

public final class KafkaEvents {

    private KafkaEvents() {}

    public record IncidentDecodedEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String incidentId,
        String sourceEventId,
        String sourceEventType,
        String sourceOrderId,
        String victimId,
        String victimPhone,
        String victimName,
        String homeAddress,
        EmergencyContact emergencyContact,
        String incidentCategory,
        String priorityLevel,
        String suspectStatus,
        List<String> tacticalFlags,
        List<String> unrecognized,
        Coordinates coordinates,
        String fullAddress,
        String rawCovertNotes,
        String incidentStatus,
        Instant decodedAt
    ) {}

    public record EmergencyContact(
        String name,
        String phone,
        String relationship
    ) {}

    public record Coordinates(
        Double lat,
        Double lng,
        Double accuracyMeters,
        Instant capturedAt
    ) {}

    public record ResponderPresenceEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String responderId,
        String callsign,
        String status,
        Double lat,
        Double lng
    ) {}

    public record DispatchStatusChangedEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String incidentId,
        String orderId,
        String responderId,
        String status,
        String reason,
        Double lat,
        Double lng
    ) {}

    public record DispatchAssignedEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String incidentId,
        String orderId,
        String responderId,
        String priorityLevel,
        String incidentCategory,
        String suspectStatus,
        List<String> tacticalFlags,
        LocationPoint location,
        SubjectInfo subject
    ) {}

    public record LocationPoint(Double lat, Double lng, String fullAddress) {}

    public record SubjectInfo(
        String victimId,
        String name,
        String phone,
        String homeAddress,
        EmergencyContact emergencyContact
    ) {}
}
```

---

### 5.2 Haversine Nearest-Responder Matching & Lifecycle Engine (`CommandCenterService.java`)

```java
// Haversine formula used by CommandCenterService to pick the nearest AVAILABLE responder:
public static double haversineDistanceKm(double lat1, double lng1, double lat2, double lng2) {
    final double earthRadiusKm = 6371.0;
    double dLat = Math.toRadians(lat2 - lat1);
    double dLng = Math.toRadians(lng2 - lng1);
    double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
        + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
        * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return earthRadiusKm * c;
}
```

**Matching Algorithm Rules:**
1. Filter `respondersById.values()` to those with `state == ResponderState.AVAILABLE` and non-null `(lat, lng)`.
2. Exclude any responder whose `responderId` is in `incident.declinedResponderIds()`.
3. If the incident has valid coordinates `(lat, lng)`, sort candidate responders by ascending `haversineDistanceKm(incident.lat, incident.lng, responder.lat, responder.lng)`. If the incident has no GPS coordinates, fall back to deterministic responder ordering.
4. Reserve the winning responder (`ResponderState.RESERVED`), set `incident.state = IncidentState.DISPATCHED` and `incident.assignedResponderId = responder.responderId()`, record a `DispatchAssignment`, and publish `dispatches.assigned` keyed by `incidentId`.
5. If no `AVAILABLE` responder is found, set `incident.state = IncidentState.AWAITING_RESPONDER`.

---

### 5.3 REST API & Real-Time Socket.IO Contract for `command_center_web_app`

#### REST Endpoints (`DispatchController.java`)
All endpoints sit under `/api/v1/dispatch` so `api-gateway` routes them automatically under `ROLE_DISPATCHER`:

| HTTP Method & Endpoint | Purpose |
| :--- | :--- |
| `GET /api/v1/dispatch/incidents` | Returns all incidents (supports optional query filters `?state=`, `?priority=`, `?needsReview=true`), sorted by priority (`PRIORITY_1_CRITICAL_IMMEDIATE` first) and `createdAt` descending. |
| `GET /api/v1/dispatch/incidents/{incidentId}` | Returns full details of a single incident, including victim info, coordinates, tactical flags, unrecognized items, and dispatch timeline. |
| `POST /api/v1/dispatch/incidents/{incidentId}/assign` | Manual operator override: assigns a specific `responderId` to an incident, publishes `dispatches.assigned`, and broadcasts real-time updates over Socket.IO. |
| `PATCH /api/v1/dispatch/incidents/{incidentId}/triage` | Operator review action for `NEEDS_REVIEW` incidents: updates `incidentCategory`, `priorityLevel`, or clears `needsOperatorReview`, triggers dispatch matching, and broadcasts `incident:updated`. |
| `GET /api/v1/dispatch/responders` | Returns all registered responders, their current `ResponderState` (`AVAILABLE`, `RESERVED`, `BUSY`, `OFF_DUTY`), callsign, live `(lat, lng)`, and active `assignedIncidentId`. |
| `GET /api/v1/dispatch/assignments` | Returns the audit log of all dispatch assignments and responder status transitions. |

#### Socket.IO Real-Time Event Streaming (`SocketIoController.java` & `SocketIoRealtimeBroadcaster.java`)
`command_center_service` exposes an Engine.IO v4 / Socket.IO v4 server endpoint at `/socket.io` on port `8084` using non-blocking Spring MVC `DeferredResult` long-polling (`0{...}` open handshake, `40{...}` namespace connect acknowledgment, `2`/`3` ping-pong heartbeats, and `42["<event>", <payload>]` event frames). `CommandCenterService` injects `RealtimeEventBroadcaster` to push live updates to `command_center_web_app`:

| Socket.IO Event | Payload Type | Emitted When |
| :--- | :--- | :--- |
| `incident:created` | `Incident` | A new decoded emergency incident is created from `incidents.decoded` (after initial triage and Haversine responder matching). |
| `incident:updated` | `Incident` | An existing incident is updated by a follow-up decoded order / duress `9999` escalation / verified cancellation (`incidents.decoded`), a responder status transition (`ACCEPTED`, `DECLINED`, `EN_ROUTE`, `ON_SCENE`, `RESOLVED` on `dispatches.status-changed`), waiting-queue auto-dispatch, manual responder assignment, or operator triage override. |
| `responder:updated` | `ResponderUnit` | A responder's duty state (`AVAILABLE`, `RESERVED`, `BUSY`, `OFF_DUTY`), assigned incident, or live GPS `(lat, lng)` is updated via `responders.presence-updated`, `dispatches.status-changed`, or dispatch assignment. |
| `dispatch:assigned` / `dispatch:status-changed` | `DispatchAssignment` | A responder assignment or status transition (`DISPATCHED`, `ACCEPTED`, `DECLINED`, `EN_ROUTE`, `ON_SCENE`, `RESOLVED`) is recorded. |

---

### 5.4 Kafka Multi-Topic Deserialization & Dead-Letter Configuration (`KafkaConfig.java`)

Because `command_center_service` consumes three topics with three distinct payload schemas (`incidents.decoded`, `responders.presence-updated`, and `dispatches.status-changed`) and producers send `spring.json.add.type.headers=false`, `KafkaConfig` provides:
1. Dedicated `ConcurrentKafkaListenerContainerFactory` beans (or `ByteArrayJsonMessageConverter` / type-specific `JsonDeserializer` factories) so each `@KafkaListener` deserializes directly into its target record (`IncidentDecodedEvent`, `ResponderPresenceEvent`, `DispatchStatusChangedEvent`).
2. A `DefaultErrorHandler` backed by `DeadLetterPublishingRecoverer` that retries failed records 3 times (1-second fixed backoff) before publishing to `<topic>.dlq` (`incidents.decoded.dlq`).

---

## 6. Verification & Testing Plan

### 6.1 Unit & Integration Tests (`command_center_service/src/test/`)

1. **`CommandCenterServiceTest`:**
   - **Triage & Nearest-Responder Selection:** Verifies that an incoming `IncidentDecodedEvent` creates a `TRIAGED` incident, calculates Haversine distance across multiple `AVAILABLE` responders, reserves the closest responder (`RESERVED`), transitions the incident to `DISPATCHED`, and publishes `dispatches.assigned`.
   - **No Responder Available → Waiting Queue → Auto-Dispatch on Presence Update:** Verifies that an incident with no `AVAILABLE` responders enters `AWAITING_RESPONDER` and automatically dispatches as soon as a responder reports `AVAILABLE` on `responders.presence-updated`.
   - **Situation Update Merging (Same `victimId`):** Verifies that a second `IncidentDecodedEvent` for the same `victimId` merges `tacticalFlags`, escalates `priorityLevel`, and republishes `dispatches.assigned` without creating a duplicate incident.
   - **Coerced Cancellation (`COERCION_DURESS_ESCALATION`):** Verifies that a coerced cancel escalates the open incident to `PRIORITY_1_CRITICAL_IMMEDIATE` and adds `COERCION_DURESS_ALERT` rather than closing the incident.
   - **Unrecognized / Silent Alarm Escalation (`NEEDS_REVIEW`):** Verifies that `UNCLASSIFIED_SILENT_ALARM` or non-empty `unrecognized` flags `needsOperatorReview = true` (`NEEDS_REVIEW`) while still dispatching an available responder.
   - **Decline & Reassignment:** Verifies that `DECLINED` on `dispatches.status-changed` releases the first responder back to `AVAILABLE`, excludes them from re-selection for that incident, and assigns the next nearest `AVAILABLE` responder.
   - **Full Lifecycle to `RESOLVED`:** Verifies `ACCEPTED` (`RESERVED` → `BUSY`), `EN_ROUTE`, `ON_SCENE`, and `RESOLVED` (`BUSY` → `AVAILABLE`), confirming `RealtimeEventBroadcaster` emits `incident:created`, `incident:updated`, `responder:updated`, and `dispatch:assigned` across each transition.
   - **Socket.IO Handshake & Real-Time Event Delivery (`socketIoBroadcasterHandshakeAndRealtimeEventDeliveryWorksEndToEnd`):** Verifies the Engine.IO v4 open handshake (`0{"sid":...}`), Socket.IO namespace connect (`40{"sid":...}`), and immediate `DeferredResult` push of `42["incident:created", ...]`.

### 6.2 CLI Verification Commands

```bash
# Run unit tests for command_center_service
cd command_center_service && ./mvnw test

# Start command_center_service locally on port 8084
cd command_center_service && ./mvnw spring-boot:run -Dspring-boot.run.profiles=local

# Inspect active incidents & responders via REST or Swagger UI
curl http://localhost:8084/api/v1/dispatch/incidents
curl http://localhost:8084/api/v1/dispatch/responders
open http://localhost:8084/swagger-ui.html
```
