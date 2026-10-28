# Technical Implementation Plan: Responder Service (`responder_service` + `api-gateway`)

## 1. Purpose & Architectural Role

The **Responder Service** is the backend for field responders in the Pizza Co. architecture: its own microservice, **`responder_service`** (Port `8086`, package `com.pizzaco.responder`), the backend counterpart of `responder_web_app` in the same way `command_center_service` backs `command_center_web_app`. It is protected by **`api-gateway`** (Port `8080`) with Keycloak.

The project proposal's rule that "the mobile apps produce nothing… they call `order_api` over REST, and it publishes on their behalf — this keeps broker credentials off phones" still holds: the responder app only calls REST endpoints through the gateway, and `responder_service` publishes to Kafka on its behalf. An earlier version lived inside `order_service`; it was split out so each service owns one concern and can be deployed and scaled on its own.

It delivers three user stories for [`responder_web_app`](responder_web_app_implementation_plan.md) (`:5174`):

| # | User Story | How the Responder Service Delivers It |
| :-: | :--- | :--- |
| **FR-1** | *As a responder, I want to be notified when there is a distress-alert dispatch so that I may act quickly.* | Every `dispatches.assigned` event is pushed instantly to the responder's open devices over a live Server-Sent Events stream (§5.4). |
| **FR-2** | *As a responder, I want to be able to update the status of the dispatch (TRIAGED, DISPATCHED, ACCEPTED, EN ROUTE, ON SCENE, RESOLVED) so that the command center is updated on the status.* | The responder reports `ACCEPTED` / `EN_ROUTE` / `ON_SCENE` / `RESOLVED` (or `DECLINED`); each step is validated and relayed to `command_center_service` on `dispatches.status-changed` (§2.1, §5.2). `TRIAGED` and `DISPATCHED` are set by the command center and shown to the responder. |
| **NFR-1** | *As a responder, I want information relayed to me in real time so I can be well prepared to make the right decisions. (Performance)* | Push instead of polling; follow-up details (e.g. a duress cancel) are pushed as updates; automatic snapshot re-sync on reconnect. Measured end to end: **median 16 ms** from order placed to responder alerted (§6.3). |

```
┌───────────────────────────────┐   1. POST /realms/pizza-co/.../token   ┌───────────────────────────────┐
│ responder_web_app (:5174)     │ ─────────────────────────────────────> │ Keycloak (:8081)              │
│ responder1 · Liam Chen        │ <───────────────────────────────────── │ realm pizza-co · responder-app│
└───────────────┬───────────────┘        RS256 access token (JWT)        └───────────────────────────────┘
                │ 2. REST + live stream (Authorization: Bearer <JWT>)
                ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ api-gateway (Port 8080)                                                   │
│ • SecurityConfig: /api/v1/responders/** requires ROLE_RESPONDER           │
│ • JwtIdentityHeaderFilter: replaces client X-User-* with verified claims  │
└───────────────┬───────────────────────────────────────────────────────────┘
                │ 3. X-User-Id: responder1 · X-Responder-Callsign: UNIT-101
                ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ responder_service (Port 8086)                                             │
│ • Serves REST API (/api/v1/responders/**) + live stream (SSE)             │
│ • Consumes `dispatches.assigned` (group: responder-service-dispatch-group)│
│ • Keeps each responder's dispatch inbox & forward-only lifecycle          │
│ • Publishes `responders.presence-updated` (key = responderId)             │
│ • Publishes `dispatches.status-changed` (key = incidentId), confirmed     │
└───────────────┬───────────────────────────────────────────▲───────────────┘
                │ produce:                                  │ produce: dispatches.assigned
                │ • responders.presence-updated             │
                │ • dispatches.status-changed               │
                ▼                                           │
┌────────────────────────────────┐                          │
│ command_center_service (8084)  │ ─────────────────────────┘
│ (unchanged)                    │
└────────────────────────────────┘

  order_service (8082) also reads `dispatches.assigned` and `dispatches.status-changed`
  (group: order-service-tracker-group) to move the caller's covert pizza tracker.
```

### Core Architectural Rules

1. **Own Dispatches Only:** The responder's identity comes exclusively from the gateway-verified Keycloak token (`X-User-Id`). A responder can only see and change their own dispatches; any other dispatch id returns `404 Not Found`, exactly as if it did not exist.
2. **Forward-Only Lifecycle:** Status moves `DISPATCHED → ACCEPTED → EN_ROUTE → ON_SCENE → RESOLVED`. A responder must accept first, may skip ahead (e.g. `EN_ROUTE → RESOLVED`), can only decline before going en route, and can never move backwards. Invalid moves return `409 Conflict`.
3. **Confirm Before Recording:** Presence and status events wait for Kafka's acknowledgement before the step is recorded. If Kafka is unavailable the responder receives `503` and the dispatch stays unchanged, so a step is never shown as done when the command center did not receive it.
4. **Push, Don't Poll:** New dispatches, new details on an existing dispatch, and reassignments are pushed to every connected device of that responder the moment they happen.
5. **Preserve the Cover Story:** The caller's pizza tracker follows the responder (`DISPATCHED → PREPARING_IN_KITCHEN`, `ACCEPTED → IN_THE_OVEN`, `EN_ROUTE`/`ON_SCENE → OUT_FOR_DELIVERY`, `RESOLVED → DELIVERED`) and all error messages stay neutral pizza-store wording. `order_service` owns the tracker and follows the same Kafka events (§5.7); `responder_service` never calls it directly.
6. **Command Center Untouched:** The responder service integrates with `command_center_service` and `command_center_web_app` exactly as the team built them — only through the existing Kafka topics.

---

## 2. Domain State Machines

### 2.1 Dispatch Lifecycle State Machine (`DispatchLifecycle`)

```
        ┌────────────────────┐
        │      TRIAGED       │   set by command_center_service
        └─────────┬──────────┘
                  │ dispatches.assigned (nearest AVAILABLE responder)
                  ▼
        ┌────────────────────┐   decline (with reason)   ┌────────────────────┐
        │     DISPATCHED     │ ────────────────────────> │      DECLINED      │
        └─────────┬──────────┘                           └────────────────────┘
                  │ accept                                         ▲
                  ▼                                                │ decline
        ┌────────────────────┐ ────────────────────────────────────┘
        │      ACCEPTED      │
        └─────────┬──────────┘
                  │ en route              (may skip ahead to ON_SCENE / RESOLVED)
                  ▼
        ┌────────────────────┐
        │      EN_ROUTE      │
        └─────────┬──────────┘
                  │ arrived on scene      (may skip ahead to RESOLVED)
                  ▼
        ┌────────────────────┐
        │      ON_SCENE      │
        └─────────┬──────────┘
                  │ resolve
                  ▼
        ┌────────────────────┐
        │      RESOLVED      │
        └────────────────────┘

  Any active dispatch ── command center gives the incident to another unit ──> REASSIGNED
```

| From ↓ / To → | `ACCEPTED` | `DECLINED` | `EN_ROUTE` | `ON_SCENE` | `RESOLVED` |
| :--- | :-: | :-: | :-: | :-: | :-: |
| **`DISPATCHED`** | ✅ | ✅ | ❌ accept first | ❌ accept first | ❌ accept first |
| **`ACCEPTED`** | — | ✅ | ✅ | ✅ | ✅ |
| **`EN_ROUTE`** | ❌ | ❌ | — | ✅ | ✅ |
| **`ON_SCENE`** | ❌ | ❌ | ❌ | — | ✅ |
| **`RESOLVED` / `DECLINED` / `REASSIGNED`** (finished) | ❌ | ❌ | ❌ | ❌ | ❌ |

### 2.2 Responder Duty State Machine (as reported by the Responder Service)

| State | Meaning | Transitions |
| :--- | :--- | :--- |
| **`OFF_DUTY`** | Responder is off shift; the command center excludes them from matching. | → `AVAILABLE` when the responder taps *Go on duty* (`POST /api/v1/responders/presence {"status":"AVAILABLE"}`). |
| **`AVAILABLE`** | On duty with live GPS; eligible for the nearest-responder match. GPS is re-sent on ~50 m of movement and every 15 s. | → `OFF_DUTY` on *Go off duty* or sign-out (both blocked in the app while a dispatch is active). The command center itself moves the responder to `RESERVED` / `BUSY` when dispatching. |

Only `AVAILABLE` and `OFF_DUTY` can be reported by a responder; anything else returns `400 Bad Request`.

---

## 3. Event-Driven Processing Matrix

| # | Kafka Topic & Trigger | Handler Method | State & Behavior Changes |
| :-: | :--- | :--- | :--- |
| **1** | `dispatches.assigned` (new incident for this responder) | `DispatchAssignedConsumer.onDispatchAssigned` → `ResponderDispatchService.recordAssignedDispatch` | Deduplicates `eventId`. Adds the dispatch to the responder's inbox as `DISPATCHED` and pushes `dispatch:assigned` to the responder's devices. (`order_service` sets the caller's order to `PREPARING_IN_KITCHEN`.) |
| **2** | `dispatches.assigned` (same incident, same responder) | `ResponderDispatchService.recordAssignedDispatch` | Command center republished with updated details (e.g. caller's follow-up order, duress escalation). Updates flags / priority / location, **keeps** the responder's progress, pushes `dispatch:updated`. |
| **3** | `dispatches.assigned` (same incident, different responder) | `ResponderDispatchService.recordAssignedDispatch` | If the previous responder's dispatch is still active → marks it `REASSIGNED` and pushes `dispatch:revoked` to them. The new responder receives it as in #1. |
| **4** | Responder taps *Go on duty / off duty* or moves | `ResponderDispatchService.updatePresence` → `ResponderKafkaProducer.publishResponderPresence` | Publishes `responders.presence-updated` (`AVAILABLE` / `OFF_DUTY` + GPS, key = `responderId`) and waits for Kafka's acknowledgement. |
| **5** | Responder accepts / declines | `ResponderDispatchService.acceptDispatch` / `declineDispatch` | Validates ownership & lifecycle (§2.1), publishes `dispatches.status-changed` (`ACCEPTED` / `DECLINED` + reason, key = `incidentId`), then records the step and pushes `dispatch:updated`. (`order_service` moves the caller's order to `IN_THE_OVEN` on `ACCEPTED`.) |
| **6** | Responder reports progress | `ResponderDispatchService.updateDispatchStatus` | Same as #5 for `EN_ROUTE` / `ON_SCENE` (caller's order → `OUT_FOR_DELIVERY`) and `RESOLVED` (→ `DELIVERED`). |
| **7** | Kafka does not acknowledge within 10 s | `ResponderKafkaProducer.sendAndConfirm` | Throws `EventRelayException` → `503 Service Unavailable`. Nothing is recorded; the responder can retry. |

---

## 4. Package Structure & Class Design

```
api-gateway/src/main/java/com/pizzaco/apigateway/
└── config/
    ├── SecurityConfig.java                 # NEW  Keycloak JWT validation; ROLE_RESPONDER on /api/v1/responders/**
    └── JwtIdentityHeaderFilter.java        # NEW  Replaces client X-User-* headers with verified token claims

responder_service/src/main/java/com/pizzaco/responder/
├── ResponderServiceApplication.java
├── config/
│   ├── ResponderExceptionHandler.java      # 400 / 401 / 404 / 409 (transition) / 503 (Kafka), neutral wording
│   ├── OpenApiConfig.java                  # Swagger UI at :8086/swagger-ui.html
│   └── SchedulingConfig.java               # Enables the live-stream keep-alive
├── controller/
│   └── ResponderController.java            # REST endpoints + GET /stream (/api/v1/responders/**)
├── messaging/
│   ├── DispatchAssignedConsumer.java       # Consumes dispatches.assigned (eventId deduplication)
│   ├── ResponderKafkaProducer.java         # Publishes presence & status changes and waits for acknowledgement
│   ├── ResponderPresenceEventPublisher.java
│   ├── DispatchStatusEventPublisher.java
│   ├── ResponderNotificationHub.java       # Server-Sent Events: snapshot, assigned / updated / revoked, keep-alive
│   └── EventRelayException.java            # Kafka did not acknowledge → 503
├── model/
│   └── ResponderModels.java                # Requests, Kafka events, ResponderDispatchView, StatusChange
└── service/
    ├── ResponderDispatchOperations.java    # Responder use cases (interface)
    ├── ResponderDispatchService.java       # Per-responder inbox, ownership, forward-only lifecycle
    ├── ResponderDispatchNotifier.java      # "Push this change to the responder" (implemented by the hub)
    ├── DispatchLifecycle.java              # DISPATCHED, ACCEPTED, EN_ROUTE, ON_SCENE, RESOLVED, DECLINED, REASSIGNED
    └── DispatchTransitionException.java    # Move not allowed → 409

order_service/src/main/java/com/pizzaco/orderservice/   (pizza tracker classes)
├── config/KafkaConfig.java                 # One listener factory per dispatch event type
├── messaging/DispatchProgressConsumer.java # Reads dispatches.assigned + dispatches.status-changed
├── model/DispatchEvents.java               # The fields of those events the tracker needs
└── service/CovertOrderTracker.java         # Maps responder progress onto the caller's pizza status
```

| Class | Single Responsibility |
| :--- | :--- |
| `ResponderController` | HTTP layer only — reads the verified responder id and delegates |
| `ResponderDispatchService` | Business rules: whose dispatch it is and which move is allowed |
| `DispatchLifecycle` | Single source of truth for the status order and allowed moves |
| `ResponderNotificationHub` | Keeps each responder's live connections and pushes events to them |
| `ResponderKafkaProducer` | Publishes presence and status events and confirms delivery |
| `CovertOrderTracker` (`order_service`) | Moves the caller's pizza tracker from the dispatch events |

---

## 5. Reference Implementation Code

### 5.1 Lifecycle Enum & View Models

#### `DispatchLifecycle.java`
```java
package com.pizzaco.responder.service;

public enum DispatchLifecycle {
    DISPATCHED,
    ACCEPTED,
    EN_ROUTE,
    ON_SCENE,
    RESOLVED,
    /** Responder turned the dispatch down; the command center reassigns the next nearest responder. */
    DECLINED,
    /** The command center gave the incident to another responder. */
    REASSIGNED;

    public boolean isFinished() {
        return this == RESOLVED || this == DECLINED || this == REASSIGNED;
    }

    /** Forward-only: accept first, may skip ahead, decline only before en route. */
    public boolean canMoveTo(DispatchLifecycle next) {
        if (isFinished()) {
            return false;
        }
        return switch (next) {
            case ACCEPTED -> this == DISPATCHED;
            case DECLINED -> this == DISPATCHED || this == ACCEPTED;
            case EN_ROUTE, ON_SCENE, RESOLVED -> this != DISPATCHED && next.ordinal() > ordinal();
            default -> false;
        };
    }
}
```

#### `ResponderModels.java` (additions)
```java
/** One step of a dispatch's lifecycle as seen by the responder. */
public record StatusChange(String status, Instant at) {}

/**
 * A dispatch in the responder's inbox: every field of DispatchAssignedEvent plus its current status and history.
 * incidentId doubles as the dispatch id in responder URLs.
 */
public record ResponderDispatchView(
    String eventId, String eventType, Instant occurredAt,
    String incidentId, String orderId, String responderId,
    String priorityLevel, String incidentCategory, String suspectStatus,
    List<String> tacticalFlags, Map<String, Object> location, Map<String, Object> subject,
    String status, List<StatusChange> statusHistory, Instant receivedAt, Instant updatedAt
) {}
```

---

### 5.2 Status Update Engine (`ResponderDispatchService.transition`)

```java
private synchronized DispatchStatusChangedEvent transition(
    String responderId, String dispatchId, DispatchLifecycle next, String reason, Double lat, Double lng
) {
    ResponderDispatch dispatch = dispatches.get(key(responderId, dispatchId));        // own dispatches only
    if (dispatch == null) {
        throw new NoSuchElementException("Dispatch not found");                         // → 404
    }
    if (!dispatch.status.canMoveTo(next)) {
        throw new DispatchTransitionException(
            "This dispatch is " + dispatch.status + " and can't be marked " + next + "."); // → 409
    }

    DispatchStatusChangedEvent event = new DispatchStatusChangedEvent(UUID.randomUUID().toString(),
        "DISPATCH_STATUS_CHANGED", Instant.now(), dispatch.assignment.incidentId(),
        dispatch.assignment.orderId(), responderId, next.name(), reason, lat, lng);
    dispatchStatusPublisher.publishDispatchStatusChanged(event);   // waits for Kafka; failure → 503, nothing changed

    moveTo(dispatch, next, event.occurredAt());                    // only now is the step recorded
    notifier.dispatchUpdated(dispatch.view());                     // push to the responder's other devices
    return event;
}
```

**Rules:**
1. Dispatches are stored per `responderId + incidentId`, so a reassigned incident is a separate dispatch for each responder.
2. Validation happens before publishing; publishing happens before recording.
3. The caller's pizza tracker is not touched here: `order_service` reads the published event (§5.7).

---

### 5.3 REST API Contract for `responder_web_app` (`ResponderController.java`)

All endpoints sit under `/api/v1/responders`, so `api-gateway` requires `ROLE_RESPONDER` for every one of them. The dispatch id is the **incident id** (as in the team's original API and Bruno collection).

| HTTP Method & Endpoint | Purpose |
| :--- | :--- |
| `POST /api/v1/responders/presence` | Go on/off duty and share GPS. Body: `{ "status": "AVAILABLE" \| "OFF_DUTY", "lat": 51.08, "lng": -114.14 }`. Publishes `responders.presence-updated`. |
| `GET /api/v1/responders/stream` | Live dispatch alerts (`text/event-stream`): `snapshot`, `dispatch:assigned`, `dispatch:updated`, `dispatch:revoked` (§5.4). |
| `GET /api/v1/responders/dispatches` | The responder's dispatches with `status` and `statusHistory`, active ones first. |
| `POST /api/v1/responders/dispatches/{incidentId}/accept` | Accept. Publishes `ACCEPTED`. |
| `POST /api/v1/responders/dispatches/{incidentId}/decline` | Decline with `{ "reason": "Vehicle or equipment issue" }`. Publishes `DECLINED` so the command center reassigns. |
| `PATCH /api/v1/responders/dispatches/{incidentId}/status` | Report progress: `{ "status": "EN_ROUTE" \| "ON_SCENE" \| "RESOLVED", "lat", "lng" }`. |

| Response | When | Example Message |
| :-: | :--- | :--- |
| `400` | Unknown status (`"PIZZA"`, `"TRIAGED"`) or duty status | *Unknown dispatch status 'PIZZA'. Use ACCEPTED, DECLINED, EN_ROUTE, ON_SCENE or RESOLVED.* |
| `401` | No / invalid / expired token | *Please sign in to your Pizza Co. account to continue.* |
| `403` | Signed in, but not `ROLE_RESPONDER` | *This Pizza Co. rewards feature is not available for your account.* |
| `404` | Dispatch doesn't exist or belongs to another responder | *Dispatch not found* |
| `409` | Move not allowed from the current status | *This dispatch is DISPATCHED and can't be marked EN_ROUTE.* |
| `503` | Kafka did not acknowledge — nothing changed, retry | *We couldn't send that update right now. Please try again.* |

---

### 5.4 Real-Time Dispatch Stream (`ResponderNotificationHub.java`)

Server-Sent Events are used for the live stream: they are built into Spring MVC (`SseEmitter`), pass through `api-gateway` with the same Keycloak token, and need no extra server or port (no Socket.IO server exists in the codebase).

```java
public SseEmitter connect(String responderId, List<ResponderDispatchView> currentDispatches) {
    SseEmitter emitter = new SseEmitter(STREAM_LIFETIME.toMillis());                 // 30 min, then the app reconnects
    emittersByResponder.computeIfAbsent(responderId, id -> ConcurrentHashMap.newKeySet()).add(emitter);
    send(responderId, emitter, EVENT_SNAPSHOT, new Snapshot(Instant.now(), currentDispatches));  // re-sync on every connect
    return emitter;
}

@Scheduled(fixedRate = 10_000)                                                       // keep-alive detects dead connections
void keepAlive() { … emitter.send(SseEmitter.event().comment("keep-alive")); … }
```

| Event | When | Payload |
| :--- | :--- | :--- |
| `snapshot` | On connect and every reconnect | `{ serverTime, dispatches: [...] }` |
| `dispatch:assigned` | Command center dispatched this responder | `ResponderDispatchView` (status `DISPATCHED`) |
| `dispatch:updated` | New details on a dispatch, or its status changed | `ResponderDispatchView` |
| `dispatch:revoked` | Command center gave the active dispatch to another unit | `ResponderDispatchView` (status `REASSIGNED`) |

Every connected device of a responder (e.g. phone + vehicle tablet) receives every event.

---

### 5.5 Gateway Security & Verified Identity (`SecurityConfig.java`, `JwtIdentityHeaderFilter.java`)

Implemented as described in [`keycloak_api_gateway_implementation_plan.md`](keycloak_api_gateway_implementation_plan.md), **enforced for responder routes only** so the customer and dispatcher flows keep working until their apps send Keycloak tokens.

```java
.authorizeExchange(exchanges -> exchanges
    .pathMatchers(HttpMethod.OPTIONS, "/**").permitAll()
    .pathMatchers("/actuator/**").permitAll()
    .pathMatchers("/api/v1/responders", "/api/v1/responders/**").hasAuthority("ROLE_RESPONDER")
    // TODO(team): enforce ROLE_CUSTOMER / ROLE_DISPATCHER once those apps authenticate with Keycloak.
    .anyExchange().permitAll()
)
```

| Header Sent to `responder_service` | Keycloak Claim | Example |
| :--- | :--- | :--- |
| `X-User-Id` | `preferred_username` (fallback `sub`) | `responder1` |
| `X-User-Name` | `name` | `Liam Chen` |
| `X-User-Email` | `email` | `liam.chen@pizzaco-resp.local` |
| `X-Responder-Callsign` | `unit_callsign` | `UNIT-101` |

Any of these headers sent by the client are **removed** and replaced with the token's values, so a responder cannot impersonate another. The username is used as the id so the command center's fleet list stays readable (`responder1 · UNIT-101`).

---

### 5.6 Confirmed Kafka Publishing (`ResponderKafkaProducer.java`)

```java
private void sendAndConfirm(String topic, String key, Object event) {
    try {
        kafkaTemplate.send(topic, key, event).get(10, TimeUnit.SECONDS);
    } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        throw new EventRelayException("Interrupted while publishing to " + topic, e);
    } catch (Exception e) {
        throw new EventRelayException("Failed to publish to " + topic, e);   // → 503
    }
}
```

Used for `responders.presence-updated` and `dispatches.status-changed`.

---

### 5.7 Covert Pizza Tracker (`order_service` → `CovertOrderTracker.java`)

`order_service` follows `dispatches.assigned` and `dispatches.status-changed` (group `order-service-tracker-group`) and moves the caller's order:

| Event | Caller's Pizza Tracker |
| :--- | :--- |
| `dispatches.assigned` for a **new** responder on the order | `PREPARING_IN_KITCHEN` |
| `dispatches.assigned` republished for the **same** responder (follow-up details) | unchanged |
| `ACCEPTED` | `IN_THE_OVEN` |
| `EN_ROUTE`, `ON_SCENE` | `OUT_FOR_DELIVERY` |
| `RESOLVED` | `DELIVERED` |
| `DECLINED` | unchanged; the next assignment counts as new |

The tracker updates a few milliseconds after the responder's step instead of in the same call, which the caller cannot notice.

---

## 6. Verification & Testing Plan

### 6.1 Unit & Integration Tests

1. **`ResponderDispatchServiceTest` (`responder_service`, 11 tests):**
   - **Targeted Delivery:** A new `dispatches.assigned` reaches only the assigned responder's inbox and live stream.
   - **Full Lifecycle Relay:** `ACCEPTED → EN_ROUTE → ON_SCENE → RESOLVED` are each published on `dispatches.status-changed` with the right `incidentId` and `responderId`, and recorded in `statusHistory`.
   - **Forward-Only Rules:** Must accept first; can't move backwards; can't decline once on scene; can't change a resolved dispatch.
   - **Input Validation:** Bogus statuses (`PIZZA`, `TRIAGED`, `DISPATCHED`) are rejected.
   - **Ownership:** A responder can't update another responder's dispatch or a made-up one, and nothing is published.
   - **Kafka Failure:** If Kafka rejects the update, the dispatch stays unchanged so the responder can retry.
   - **Follow-Up Information:** A republished assignment (e.g. duress escalation) is pushed as an update and keeps the responder's progress.
   - **Decline & Reassignment:** After a decline, the next responder receives the incident; the decliner keeps it as `DECLINED`.
   - **Reassignment Notice:** If the command center reassigns an active dispatch, the previous responder gets `dispatch:revoked`.
   - **Inbox Order & Presence:** Active dispatches are listed first; presence accepts only `AVAILABLE` / `OFF_DUTY`.
2. **`ResponderControllerTest` (`responder_service`, 3 tests):** Live stream sends a snapshot then pushes new dispatches immediately (and never another responder's); endpoints return clear `400` / `401` / `404` / `409`; Kafka outage returns `503`.
3. **`ResponderRouteSecurityTest` (`api-gateway`, 5 tests):** No token → `401`; invalid token → `401`; customer or dispatcher token → `403`; a responder's request is routed to `responder_service` with their **verified** identity even when sending a spoofed `X-User-Id`; Keycloak realm roles become authorities.
4. **`OrderServiceTest` (`order_service`):** The caller's covert pizza tracker follows the responder through the dispatch (team's existing scenario, now driven by the dispatch events), and only goes back to the kitchen when a new responder takes the order.

### 6.2 CLI Verification Commands

```bash
# Run unit tests
cd responder_service && ./mvnw test   # 15 tests
cd order_service     && ./mvnw test   # 6 tests
cd api-gateway       && ./mvnw test   # 6 tests

# Sign in as responder1 (Keycloak) and keep the token
TOKEN=$(curl -s -X POST http://localhost:8081/realms/pizza-co/protocol/openid-connect/token \
  -d client_id=responder-app -d grant_type=password \
  -d username=responder1 --data-urlencode 'password=Responder1!2026' | jq -r .access_token)

# Go on duty near the University of Calgary
curl -X POST http://localhost:8080/api/v1/responders/presence \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"status":"AVAILABLE","lat":51.08,"lng":-114.14}'

# Watch the live dispatch stream (place an order in another terminal)
curl -N http://localhost:8080/api/v1/responders/stream -H "Authorization: Bearer $TOKEN"

# Accept and report progress (incidentId from the stream)
curl -X POST  http://localhost:8080/api/v1/responders/dispatches/<incidentId>/accept -H "Authorization: Bearer $TOKEN"
curl -X PATCH http://localhost:8080/api/v1/responders/dispatches/<incidentId>/status \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"status":"EN_ROUTE"}'

# Confirm the command center was updated
curl http://localhost:8080/api/v1/dispatch/incidents
open http://localhost:8086/swagger-ui.html
```

### 6.3 Measured Results (Local Stack)

| Check | Result |
| :--- | :--- |
| Order placed → `dispatch:assigned` on the responder's stream (5 runs, through adapter, command center, Kafka, `responder_service`, `api-gateway`) | median **23 ms**, worst 70 ms (16 ms median before the split) |
| Caller's pizza tracker after each responder step (`order_service` reading the dispatch events) | `PREPARING_IN_KITCHEN` → `IN_THE_OVEN` → `OUT_FOR_DELIVERY` → `DELIVERED`, within 0.5 s of each step |
| Command-center manual assign → responder's inbox | **9–13 ms** |
| Responder `ACCEPTED` / `EN_ROUTE` / `ON_SCENE` / `RESOLVED` → command-center incident state | Reflected at every step |
| Responder `DECLINED` → command center reassigns next nearest unit | ✅ (`EMS-202`) |
| `api-gateway` killed and restarted mid-shift | Stream reconnects; a dispatch sent during the outage is still delivered and alerted |
| Spoofed `X-User-Id` header | Ignored — verified identity used |

### 6.4 Known Limitations

| Limitation | Suggested Next Step |
| :--- | :--- |
| Dispatch inboxes are in memory; restarting `responder_service` empties them while the command center keeps its assignments | Persist dispatches in a `responder_db` (PostgreSQL) or rebuild the inbox from `dispatches.assigned` on start-up |
| The pizza tracker's "current responder per order" is in memory too; a restarted `order_service` treats the next assignment for an order as new | Persist it with the orders once `order_service` moves to `order_db` |
| A verified safe-PIN cancellation isn't sent to the responder (no "dispatch cancelled" event exists) | Add a cancellation event in `command_center_service` (owner's decision) |
| Customer and dispatcher routes are not yet enforced at the gateway | Switch to `ROLE_CUSTOMER` / `ROLE_DISPATCHER` once those apps send Keycloak tokens |
