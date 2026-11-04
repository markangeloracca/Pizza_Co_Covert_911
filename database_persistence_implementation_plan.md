# Pizza Co. Database Persistence Implementation Plan

Move every service off in-memory maps and onto PostgreSQL, so that orders, order status, incidents, incident logs, dispatches, responder logs and event-processing state survive restarts and form a permanent record. Add archiving for completed and cancelled incidents.

---

## 1. Why this is needed

Today no service writes business data to a database. Postgres runs in Docker, but only Keycloak uses it.

| Service | What is held in memory today | Lost on restart |
|---|---|---|
| `order_service` | `OrderService.ordersById`, `OrderService.idempotencyStore`, `CovertOrderTracker.activeResponderByOrder`, `DispatchProgressConsumer.processedEventIds` | All orders, statuses, idempotency keys |
| `order_incident_adapter_service` | `OrderPlacedConsumer.processedEventIds`, `InMemorySafePinVerifier.verifiedSafePinsByUser` (plaintext PINs) | Dedup state, registered safe PINs |
| `command_center_service` | `CommandCenterService.incidentsById`, `respondersById`, `assignmentHistory`, `processedEventIds` in 3 consumers | All incidents, the responder pool, assignment history |
| `responder_service` | `ResponderDispatchService.dispatches` (with status history), `DispatchAssignedConsumer.processedEventIds` | Every responder's dispatch inbox and history |

The code also breaks the reliability rules in `CLAUDE.md`:

- **Persist before acknowledging:** orders are only held in memory.
- **Transactional outbox:** there is none. `kafkaTemplate.send(...)` is fire-and-forget, so if Kafka is down at checkout the customer sees "confirmed" and the event is lost.
- **Idempotent consumers:** dedup sets are lost on restart, so replayed events can be processed twice.
- **Acknowledgment timeout (Action #13):** not implemented. A dispatch nobody answers is never reassigned.

---

## 2. Target architecture

```
                   ┌──────────────────────── PostgreSQL 16 (pizza-co-postgres) ──────────────────────────┐
                   │  order_db          adapter_db           command_center_db       responder_db        │
                   └────▲─────────────────▲─────────────────────────▲────────────────────────▲────────────┘
                        │ JPA + Flyway    │                         │                        │
┌───────────────┐       │        ┌────────┴───────────────┐  ┌──────┴─────────────┐   ┌──────┴────────────┐
│ order_service │───────┘        │ order_incident_adapter │  │ command_center     │   │ responder_service │
│   outbox ─────┼──> Kafka ────> │   outbox ──────────────┼─>│   outbox ──────────┼──>│   outbox ─────────┼─> Kafka
└───────────────┘                └────────────────────────┘  └────────────────────┘   └───────────────────┘
```

Principles:

1. **One database per service, no shared tables.** Each service has its own database and its own Postgres login. No service can read another's data, which also keeps the decoding tables away from `order_service`, the backend for `pizza_app`.
2. **The database is the source of truth; Kafka carries changes.** Every state change and the events it produces are committed in **one local transaction** (transactional outbox). A separate relay publishes outbox rows to Kafka.
3. **Consumers deduplicate in the database.** The `processed_events` insert and the state change share one transaction. The Kafka offset is committed only after that transaction commits.
4. **Logs are append-only.** Incident, dispatch and responder logs are only ever inserted, never updated or deleted by application code.
5. **Archiving is a state, not a delete.** Archived rows stay in place with an `archived_at` marker (see §7).
6. **Services and Kafka topics do not change.** No new cross-service HTTP calls. No new topics are needed (one optional topic is listed in §11).

---

## 3. Shared technical decisions (all four services)

| Concern | Decision |
|---|---|
| Driver / ORM | `org.postgresql:postgresql`, `spring-boot-starter-data-jpa` (Hibernate 6.6 via Boot 3.4.3) |
| Schema management | **Flyway** (`flyway-core`, `flyway-database-postgresql`), scripts in `src/main/resources/db/migration/V<n>__<desc>.sql`. `spring.jpa.hibernate.ddl-auto=validate`, never `update`. |
| IDs | `uuid` for IDs the system generates (`orderId`, `incidentId`, `eventId`, `assignmentId`). `text` for identity IDs from Keycloak (`userId`, `responderId`), because seeds use names like `customer1`. |
| Timestamps | `timestamptz`, stored in UTC; Java `Instant`. Set `hibernate.jdbc.time_zone=UTC`. |
| Enums | `text` plus a `CHECK` constraint, mapped with `@Enumerated(EnumType.STRING)`. Avoid Postgres `ENUM` types, which are painful to change. |
| Lists (flags, add-ons) | `text[]` via `@JdbcTypeCode(SqlTypes.ARRAY)`, or `jsonb` for nested structures (items, emergency contact). |
| Concurrency | Optimistic locking with a `version bigint` column (`@Version`) on mutable aggregates. Reserve a responder with a conditional update (`UPDATE … WHERE state = 'AVAILABLE'`). |
| Code structure | Keep domain records (`Incident`, `StoredOrder`, …) as they are. Add a `persistence` package per service: JPA entities, Spring Data repositories, mappers. Services depend on a **repository port interface** (DIP, consistent with `solid_refactoring_documentation.md`), e.g. `IncidentStore`, `OrderStore`. |
| Connection config | `spring.datasource.url=${DB_URL:jdbc:postgresql://localhost:5432/<service>_db}`, `username=${DB_USERNAME:<service>_svc}`, `password=${DB_PASSWORD:<service>_svc}`. HikariCP defaults, `maximum-pool-size: 10`. |
| Tests | Testcontainers `postgresql` module plus the existing Kafka Testcontainers. No H2: behaviour must match Postgres (arrays, `jsonb`, `SKIP LOCKED`). |
| Privacy | Never log entities or payloads, IDs only. Don't enable Hibernate SQL parameter logging in any profile, since it prints PII. Seeds and tests use fake data only. |

### 3.1 Reusable building blocks (same shape in every service)

**`processed_events`** (consumer idempotency)

```sql
CREATE TABLE processed_events (
    event_id      uuid        NOT NULL,
    consumer      text        NOT NULL,          -- e.g. 'incidents.decoded' listener name
    processed_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (event_id, consumer)
);
```

The consumer runs, inside `@Transactional`: `INSERT … ON CONFLICT DO NOTHING`. If 0 rows were inserted, the event is a duplicate: skip it and return. Otherwise apply the state change. Old rows are purged after 30 days, which is longer than Kafka retention.

**`outbox_events`** (transactional outbox)

```sql
CREATE TABLE outbox_events (
    id             bigserial   PRIMARY KEY,
    event_id       uuid        NOT NULL UNIQUE,
    topic          text        NOT NULL,
    message_key    text        NOT NULL,
    event_type     text        NOT NULL,
    payload        jsonb       NOT NULL,
    created_at     timestamptz NOT NULL DEFAULT now(),
    published_at   timestamptz,
    attempts       int         NOT NULL DEFAULT 0,
    last_error     text
);
CREATE INDEX outbox_unpublished_idx ON outbox_events (id) WHERE published_at IS NULL;
```

- A publisher implementation such as `OutboxOrderEventPublisher implements OrderEventPublisher` **inserts a row** instead of calling Kafka. The existing publisher interfaces stay, so callers don't change.
- `OutboxRelay` (`@Scheduled(fixedDelay = 200ms)`):
  `SELECT … WHERE published_at IS NULL ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED`, then `kafkaTemplate.send(...).get(timeout)` for each row in order, then sets `published_at`. On failure it increments `attempts`, stores the error class name (not the payload) and stops the batch to keep per-key order.
- Producer settings stay `acks=all`, `enable.idempotence=true`. Delivery is at least once and consumers already dedup on `eventId`.
- Published rows are purged after 7 days. The payload contains PII, so it must not be kept forever; the permanent record lives in the domain tables.
- Alert (log at `ERROR` plus an actuator health indicator turning `DOWN`) when the oldest unpublished row is older than 30 s.

Put these in each service as a small `outbox` package. A shared library module is optional later. Copying about 150 lines four times is acceptable for now and keeps services independent.

---

## 4. Infrastructure changes

### 4.1 Databases and logins: `infra/postgres/init-db.sql`

```sql
-- One database per service. No shared tables.
CREATE DATABASE keycloak_db;
CREATE DATABASE auth_db;            -- existing; unused by app services (keep for Keycloak/auth work)
CREATE DATABASE order_db;
CREATE DATABASE adapter_db;
CREATE DATABASE command_center_db;
CREATE DATABASE responder_db;

-- One least-privilege login per service (local dev passwords only)
CREATE ROLE order_svc          LOGIN PASSWORD 'order_svc';
CREATE ROLE adapter_svc        LOGIN PASSWORD 'adapter_svc';
CREATE ROLE command_center_svc LOGIN PASSWORD 'command_center_svc';
CREATE ROLE responder_svc      LOGIN PASSWORD 'responder_svc';

ALTER DATABASE order_db          OWNER TO order_svc;
ALTER DATABASE adapter_db        OWNER TO adapter_svc;
ALTER DATABASE command_center_db OWNER TO command_center_svc;
ALTER DATABASE responder_db      OWNER TO responder_svc;

REVOKE CONNECT ON DATABASE order_db, adapter_db, command_center_db, responder_db FROM PUBLIC;
GRANT  CONNECT ON DATABASE order_db          TO order_svc;
GRANT  CONNECT ON DATABASE adapter_db        TO adapter_svc;
GRANT  CONNECT ON DATABASE command_center_db TO command_center_svc;
GRANT  CONNECT ON DATABASE responder_db      TO responder_svc;
```

The init script runs only on an empty volume. Existing developers either run `docker compose -f infra/docker-compose.yml down -v`, which wipes Keycloak data too, or rely on the `start-all.sh` change below.

### 4.2 `start-all.sh`

- Extend `ensure_postgres_databases()` to loop over `keycloak_db auth_db order_db adapter_db command_center_db responder_db`, and to create the four `*_svc` roles if missing (`SELECT 1 FROM pg_roles WHERE rolname = …`).
- Pass `DB_URL` / `DB_USERNAME` / `DB_PASSWORD` to each Spring service, or rely on the `application.yml` defaults.
- Services must start only after Postgres is healthy. The existing `pg_isready` loop already handles this.

### 4.3 `pom.xml` (all four services)

```xml
<dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-data-jpa</artifactId></dependency>
<dependency><groupId>org.postgresql</groupId><artifactId>postgresql</artifactId><scope>runtime</scope></dependency>
<dependency><groupId>org.flywaydb</groupId><artifactId>flyway-core</artifactId></dependency>
<dependency><groupId>org.flywaydb</groupId><artifactId>flyway-database-postgresql</artifactId></dependency>
<!-- test -->
<dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-testcontainers</artifactId><scope>test</scope></dependency>
<dependency><groupId>org.testcontainers</groupId><artifactId>postgresql</artifactId><scope>test</scope></dependency>
<dependency><groupId>org.testcontainers</groupId><artifactId>kafka</artifactId><scope>test</scope></dependency>
<dependency><groupId>org.testcontainers</groupId><artifactId>junit-jupiter</artifactId><scope>test</scope></dependency>
```

Add `@EnableScheduling` where not already present (the outbox relay and archive jobs need it).

---

## 5. Per-service schemas and code changes

### 5.1 `order_service` → `order_db`

**Tables (`V1__orders.sql`)**

```sql
CREATE TABLE orders (
    order_id        uuid        PRIMARY KEY,
    user_id         text        NOT NULL,
    order_type      text        NOT NULL CHECK (order_type IN ('DELIVERY','PICKUP')),
    status          text        NOT NULL,                     -- CustomerOrderStatus
    location        jsonb,                                    -- lat, lng, accuracy, address, unit, accessCode
    order_add_ons   text[]      NOT NULL DEFAULT '{}',
    instructions    text,
    created_at      timestamptz NOT NULL,
    updated_at      timestamptz NOT NULL,
    completed_at    timestamptz,                              -- set on DELIVERED / ORDER_CANCELLED
    archived_at     timestamptz,                              -- see §7.4
    version         bigint      NOT NULL DEFAULT 0
);
CREATE INDEX orders_user_active_idx ON orders (user_id, created_at DESC) WHERE archived_at IS NULL;

CREATE TABLE order_items (
    order_id      uuid  NOT NULL REFERENCES orders(order_id),
    line_no       int   NOT NULL,
    menu_item_id  text  NOT NULL,
    quantity      int   NOT NULL CHECK (quantity > 0),
    size          text,
    crust         text,
    add_ons       text[] NOT NULL DEFAULT '{}',
    extras        text[] NOT NULL DEFAULT '{}',
    PRIMARY KEY (order_id, line_no)
);

-- Customer-visible status timeline (the "order status log")
CREATE TABLE order_status_history (
    id          bigserial   PRIMARY KEY,
    order_id    uuid        NOT NULL REFERENCES orders(order_id),
    status      text        NOT NULL,
    source      text        NOT NULL,   -- CUSTOMER | DISPATCH_EVENT | SYSTEM
    source_event_id uuid,               -- Kafka eventId that caused it, if any
    changed_at  timestamptz NOT NULL
);
CREATE INDEX order_status_history_order_idx ON order_status_history (order_id, changed_at);

CREATE TABLE idempotency_keys (
    user_id          text        NOT NULL,
    idempotency_key  text        NOT NULL,
    payload_hash     char(64)    NOT NULL,
    order_id         uuid        NOT NULL REFERENCES orders(order_id),
    response         jsonb       NOT NULL,      -- OrderReceiptResponse
    created_at       timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, idempotency_key)
);

-- Replaces CovertOrderTracker.activeResponderByOrder
CREATE TABLE order_dispatch_tracking (
    order_id              uuid PRIMARY KEY REFERENCES orders(order_id),
    active_responder_id   text,
    updated_at            timestamptz NOT NULL
);

-- + processed_events, outbox_events (§3.1)
```

`order_db` must **not** hold decoded meanings: no incident category, priority or flags. It stores only the plain menu codes the customer picked.

**Code changes**

| File | Change |
|---|---|
| `service/OrderService.java` | Replace both maps with `OrderStore` / `IdempotencyStore` ports. `placeOrder`, `modifyOrder` and `cancelOrder` become `@Transactional`: write order + items + status history + outbox row in one commit, then return the receipt. The receipt is returned only after commit. |
| `service/OrderService.cancelOrder` | Today the stored order is not updated. Record `ORDER_CANCEL_REQUESTED` in `order_status_history` and set `status = ORDER_CANCELLED` (or a neutral "cancellation pending" status) so the record matches what the customer was told. |
| Idempotency race | Two simultaneous requests with the same key: insert into `idempotency_keys` inside the same transaction. On a unique-violation, roll back and return the stored response. |
| `service/CovertOrderTracker.java` | Read and write `order_dispatch_tracking` instead of the map. Each status change appends to `order_status_history` with `source = DISPATCH_EVENT`. |
| `messaging/OrderKafkaProducer.java` | Replace it with `OutboxOrderEventPublisher` (writes to the outbox) and `OutboxRelay` (the only code that calls `KafkaTemplate`). |
| `messaging/DispatchProgressConsumer.java` | Replace `processedEventIds` with the `processed_events` table. Make the listener method `@Transactional`. |
| `getOrdersForUser` | Query `orders_user_active_idx`, paginated (default 20). Exclude archived orders (§7.4). |

### 5.2 `order_incident_adapter_service` → `adapter_db`

This service decodes orders. Its tables can hold decoded meanings, because `pizza_app` never talks to it.

```sql
CREATE TABLE user_safe_pins (
    user_id     text        PRIMARY KEY,
    pin_hash    text        NOT NULL,     -- BCrypt; never plaintext
    updated_at  timestamptz NOT NULL
);

-- Audit of every decode: what came in (codes only) and what it decoded to
CREATE TABLE decode_log (
    id                 bigserial   PRIMARY KEY,
    source_event_id    uuid        NOT NULL UNIQUE,
    source_event_type  text        NOT NULL,   -- ORDER_PLACED | ORDER_MODIFIED | ORDER_CANCEL_REQUESTED
    order_id           uuid        NOT NULL,
    victim_id          text        NOT NULL,
    incident_id        uuid,                   -- emitted incidentId
    incident_category  text,
    priority_level     text,
    suspect_status     text,
    incident_status    text,                   -- NEW_REPORT | SITUATION_UPDATE | CANCELLATION_REQUESTED | COERCION_DURESS_ESCALATION
    tactical_flags     text[]      NOT NULL DEFAULT '{}',
    unrecognized       text[]      NOT NULL DEFAULT '{}',
    decoded_at         timestamptz NOT NULL
);
CREATE INDEX decode_log_order_idx ON decode_log (order_id);

-- + processed_events, outbox_events (§3.1)
```

- `InMemorySafePinVerifier` becomes `JdbcSafePinVerifier`, which compares with `BCryptPasswordEncoder.matches`. Seed the five demo users in a Flyway **repeatable** migration under a `dev` profile (`R__dev_seed_safe_pins.sql`), with hashes only and fake users only. The duress code `9999` stays a constant in code, not a row.
- `OrderPlacedConsumer`: in one `@Transactional` method, insert into `processed_events`, insert into `decode_log`, write the `incidents.decoded` outbox row. Replace the direct `KafkaDecodedIncidentPublisher` send with the outbox. The existing DLQ recoverer still covers deserialization failures.
- The decode log is not personal data beyond `victim_id`. Don't copy name, phone or address into it.

### 5.3 `command_center_service` → `command_center_db`

This is the core of the work. It holds incidents, the incident log, assignment history, the responder pool and archiving.

```sql
CREATE TABLE incidents (
    incident_id            uuid        PRIMARY KEY,
    source_order_id        uuid        NOT NULL,
    victim_id              text        NOT NULL,
    victim_name            text,
    victim_phone           text,
    home_address           text,
    emergency_contact      jsonb,
    incident_category      text        NOT NULL,
    priority_level         text        NOT NULL,
    suspect_status         text,
    tactical_flags         text[]      NOT NULL DEFAULT '{}',
    unrecognized           text[]      NOT NULL DEFAULT '{}',
    lat                    double precision,
    lng                    double precision,
    location_accuracy_m    double precision,
    location_captured_at   timestamptz,
    full_address           text,
    latest_report_status   text        NOT NULL,   -- IncidentStatus
    state                  text        NOT NULL,   -- IncidentState (adds CANCELLED, see below)
    needs_operator_review  boolean     NOT NULL DEFAULT false,
    assigned_responder_id  text,
    created_at             timestamptz NOT NULL,
    updated_at             timestamptz NOT NULL,
    triaged_at             timestamptz,
    dispatched_at          timestamptz,
    accepted_at            timestamptz,
    en_route_at            timestamptz,
    on_scene_at            timestamptz,
    resolved_at            timestamptz,
    cancelled_at           timestamptz,
    closed_at              timestamptz,            -- = resolved_at or cancelled_at; drives auto-archive
    archived_at            timestamptz,
    archived_by            text,                   -- operator username or 'system'
    archive_reason         text,
    version                bigint      NOT NULL DEFAULT 0,
    CONSTRAINT archived_only_when_closed CHECK (archived_at IS NULL OR state IN ('RESOLVED','CANCELLED'))
);
-- At most one open incident per victim: enforces Action #5 at the database level
CREATE UNIQUE INDEX incidents_one_open_per_victim
    ON incidents (victim_id) WHERE state NOT IN ('RESOLVED','CANCELLED');
CREATE INDEX incidents_active_idx   ON incidents (state, priority_level, created_at DESC) WHERE archived_at IS NULL;
CREATE INDEX incidents_archived_idx ON incidents (archived_at DESC) WHERE archived_at IS NOT NULL;
CREATE INDEX incidents_closed_unarchived_idx ON incidents (closed_at) WHERE archived_at IS NULL AND closed_at IS NOT NULL;

CREATE TABLE incident_declined_responders (
    incident_id   uuid NOT NULL REFERENCES incidents(incident_id),
    responder_id  text NOT NULL,
    declined_at   timestamptz NOT NULL,
    PRIMARY KEY (incident_id, responder_id)
);

-- Covert notes / situation-update history (replaces covertNotesHistory list)
CREATE TABLE incident_notes (
    id            bigserial   PRIMARY KEY,
    incident_id   uuid        NOT NULL REFERENCES incidents(incident_id),
    source        text        NOT NULL,   -- CUSTOMER_ORDER | OPERATOR
    author        text,                   -- operator username, null for customer
    note          text        NOT NULL,
    created_at    timestamptz NOT NULL
);

-- THE INCIDENT LOG: append-only audit trail of everything that happened to an incident
CREATE TABLE incident_events (
    id               bigserial   PRIMARY KEY,
    incident_id      uuid        NOT NULL REFERENCES incidents(incident_id),
    event_type       text        NOT NULL,
      -- CREATED, TRIAGED, FLAGGED_FOR_REVIEW, SITUATION_UPDATE, PRIORITY_ESCALATED, DURESS_ESCALATION,
      -- AWAITING_RESPONDER, DISPATCHED, ACCEPTED, DECLINED, ACK_TIMEOUT, REASSIGNED, EN_ROUTE, ON_SCENE,
      -- RESOLVED, CANCELLED, TRIAGE_OVERRIDE, MANUAL_ASSIGN, RESPONDER_WENT_OFF_DUTY, ARCHIVED, UNARCHIVED
    from_state       text,
    to_state         text,
    actor_type       text        NOT NULL,   -- SYSTEM | OPERATOR | RESPONDER | CUSTOMER
    actor_id         text,
    responder_id     text,
    source_event_id  uuid,                   -- Kafka eventId that caused it, if any
    details          jsonb,                  -- e.g. {"priorityFrom":"PRIORITY_2_URGENT","priorityTo":"PRIORITY_1_CRITICAL_IMMEDIATE"}
    occurred_at      timestamptz NOT NULL
);
CREATE INDEX incident_events_incident_idx ON incident_events (incident_id, occurred_at);

-- Replaces assignmentHistory (CopyOnWriteArrayList)
CREATE TABLE dispatch_assignments (
    assignment_id     uuid        PRIMARY KEY,
    incident_id       uuid        NOT NULL REFERENCES incidents(incident_id),
    order_id          uuid        NOT NULL,
    responder_id      text        NOT NULL,
    priority_level    text        NOT NULL,
    incident_category text        NOT NULL,
    status            text        NOT NULL,   -- OFFERED | ACCEPTED | DECLINED | TIMED_OUT | RELEASED | COMPLETED
    reason            text,
    distance_km       double precision,
    assigned_at       timestamptz NOT NULL,
    ack_deadline_at   timestamptz,            -- for Action #13 timeout
    acknowledged_at   timestamptz,
    closed_at         timestamptz,
    updated_at        timestamptz NOT NULL
);
CREATE INDEX dispatch_assignments_incident_idx ON dispatch_assignments (incident_id, assigned_at);
CREATE INDEX dispatch_assignments_pending_ack_idx ON dispatch_assignments (ack_deadline_at) WHERE status = 'OFFERED';

-- Command center's local view of responders (built from responders.presence-updated)
CREATE TABLE responder_units (
    responder_id          text        PRIMARY KEY,
    callsign              text,
    state                 text        NOT NULL,   -- OFF_DUTY | AVAILABLE | RESERVED | BUSY
    lat                   double precision,
    lng                   double precision,
    assigned_incident_id  uuid,
    last_presence_at      timestamptz,
    updated_at            timestamptz NOT NULL,
    version               bigint      NOT NULL DEFAULT 0
);
CREATE INDEX responder_units_available_idx ON responder_units (state) WHERE state = 'AVAILABLE';

-- Responder state log from the dispatcher's point of view (duty changes, reservations)
CREATE TABLE responder_state_log (
    id             bigserial   PRIMARY KEY,
    responder_id   text        NOT NULL,
    from_state     text,
    to_state       text        NOT NULL,
    incident_id    uuid,
    cause          text        NOT NULL,   -- PRESENCE_EVENT | DISPATCH_OFFER | ACCEPTED | DECLINED | ACK_TIMEOUT | RESOLVED | CANCELLED
    source_event_id uuid,
    occurred_at    timestamptz NOT NULL
);
CREATE INDEX responder_state_log_responder_idx ON responder_state_log (responder_id, occurred_at);

-- Operator review queue for events that hit incidents.decoded.dlq (optional, Phase 3b)
CREATE TABLE dead_letter_events (
    id            bigserial   PRIMARY KEY,
    topic         text        NOT NULL,
    partition_no  int         NOT NULL,
    offset_no     bigint      NOT NULL,
    event_id      uuid,
    error_class   text        NOT NULL,
    received_at   timestamptz NOT NULL,
    reviewed_at   timestamptz,
    reviewed_by   text,
    UNIQUE (topic, partition_no, offset_no)
);

-- + processed_events, outbox_events (§3.1)
```

**Domain change: add an explicit `CANCELLED` state**

Today `handleVerifiedCancellation` sets `state = RESOLVED` with `latestReportStatus = CANCELLATION_REQUESTED`. A cancelled incident and a resolved one look the same in reports. Changes:

- Add `CANCELLED` to `IncidentState`. `isOpen()` returns `false` for both `RESOLVED` and `CANCELLED`.
- `handleVerifiedCancellation` moves to `CANCELLED`, sets `cancelled_at` and `closed_at`, writes a `CANCELLED` row to `incident_events`, sets the open assignment to `RELEASED` and the responder back to `AVAILABLE`.
- `command_center_web_app` types and filters gain `CANCELLED`. The Socket.IO payload gains the new state value, a backward-compatible addition.
- The duress PIN path is unchanged: `9999` escalates and never cancels.

**Code changes**

| File | Change |
|---|---|
| `service/CommandCenterService.java` | Replace `incidentsById`, `respondersById` and `assignmentHistory` with `IncidentStore`, `ResponderUnitStore` and `AssignmentStore` ports. Each public `handle*` / `manualAssign` / `triageOverride` method becomes `@Transactional`. Every state change goes through one helper, `transition(incident, toState, eventType, actor, details)`, which updates the row **and** appends to `incident_events`. Keep `synchronized` while running a single instance. `@Version` plus the open-incident unique index protect correctness if it is ever scaled out. |
| `findOpenIncidentForVictim` | `SELECT … WHERE victim_id = ? AND state NOT IN ('RESOLVED','CANCELLED') FOR UPDATE` |
| `assignResponderToIncident` | Reserve with `UPDATE responder_units SET state='RESERVED', assigned_incident_id=?, version=version+1 WHERE responder_id=? AND state='AVAILABLE'`. If 0 rows are updated, try the next candidate. Insert a `dispatch_assignments` row with `ack_deadline_at = now() + app.dispatch.ack-timeout` (default 90 s). Write the `dispatches.assigned` outbox row. |
| `HaversineNearestResponderStrategy` | Unchanged. Feed it `responder_units` rows with `state='AVAILABLE'`. (Moving distance into SQL/PostGIS is a later option.) |
| **New** `service/AckTimeoutScheduler` | `@Scheduled(fixedDelay = 5s)`: find `dispatch_assignments WHERE status='OFFERED' AND ack_deadline_at < now() FOR UPDATE SKIP LOCKED`, mark them `TIMED_OUT`, release the responder, log `ACK_TIMEOUT`, re-run matching. This implements Action #13, which is missing today. |
| `messaging/*Consumer.java` (3) | Replace `processedEventIds` with `processed_events`. The listener method is `@Transactional`. |
| `messaging/CommandCenterKafkaProducer.java` | Replace it with the outbox publisher plus `OutboxRelay`. |
| `messaging/SocketIoRealtimeBroadcaster.java` | Broadcast **after commit** (`@TransactionalEventListener(phase = AFTER_COMMIT)`) so the dashboard never shows a change that was rolled back. The initial snapshot reads non-archived incidents from the database. |
| `controller/DispatchController.java` | `GET /incidents` is backed by `incidents_active_idx`, paginated. Add `GET /incidents/{id}/events` (the incident log), `GET /responders/{id}/log`, and the archive endpoints in §7.3. |
| Startup | On boot, state comes from the database, so there is nothing to rebuild. The responder pool also stays correct, because presence events are idempotent upserts. |

### 5.4 `responder_service` → `responder_db`

```sql
CREATE TABLE responder_dispatches (
    responder_id     text        NOT NULL,
    incident_id      uuid        NOT NULL,
    order_id         uuid        NOT NULL,
    assigned_event_id uuid       NOT NULL,     -- latest dispatches.assigned eventId (republished on situation updates)
    priority_level   text,
    incident_category text,
    suspect_status   text,
    tactical_flags   text[]      NOT NULL DEFAULT '{}',
    location         jsonb,
    subject          jsonb,                    -- name, phone, homeAddress, emergencyContact
    status           text        NOT NULL,     -- DispatchLifecycle
    received_at      timestamptz NOT NULL,
    updated_at       timestamptz NOT NULL,
    finished_at      timestamptz,              -- RESOLVED / DECLINED / REASSIGNED
    archived_at      timestamptz,
    version          bigint      NOT NULL DEFAULT 0,
    PRIMARY KEY (responder_id, incident_id)    -- matches today's map key
);
CREATE INDEX responder_dispatches_inbox_idx ON responder_dispatches (responder_id, received_at DESC) WHERE archived_at IS NULL;

-- Responder's own action log for each dispatch (replaces in-memory history list)
CREATE TABLE dispatch_status_history (
    id            bigserial   PRIMARY KEY,
    responder_id  text        NOT NULL,
    incident_id   uuid        NOT NULL,
    status        text        NOT NULL,
    reason        text,
    lat           double precision,
    lng           double precision,
    changed_at    timestamptz NOT NULL,
    FOREIGN KEY (responder_id, incident_id) REFERENCES responder_dispatches (responder_id, incident_id)
);

-- RESPONDER LOG: duty changes and location reports sent from responder_web_app
CREATE TABLE responder_presence_log (
    id            bigserial   PRIMARY KEY,
    responder_id  text        NOT NULL,
    status        text        NOT NULL,     -- AVAILABLE | OFF_DUTY
    lat           double precision,
    lng           double precision,
    reported_at   timestamptz NOT NULL
);
CREATE INDEX responder_presence_log_idx ON responder_presence_log (responder_id, reported_at DESC);

-- Latest known presence (fast lookup; the log above is history)
CREATE TABLE responder_presence (
    responder_id  text        PRIMARY KEY,
    callsign      text,
    status        text        NOT NULL,
    lat           double precision,
    lng           double precision,
    updated_at    timestamptz NOT NULL
);

-- + processed_events, outbox_events (§3.1)
```

| File | Change |
|---|---|
| `service/ResponderDispatchService.java` | Replace the `dispatches` map with `ResponderDispatchStore`. `accept`, `decline` and `updateStatus` are `@Transactional`: lock the row, check `DispatchLifecycle.canMoveTo`, update the status, append `dispatch_status_history`, write the `dispatches.status-changed` outbox row. A REST call returns success only after commit. |
| Presence endpoint | Upsert `responder_presence`, append `responder_presence_log`, write the `responders.presence-updated` outbox row. To control volume, only log a location change when the responder moved more than 25 m or 60 s have passed (configurable). |
| `messaging/DispatchAssignedConsumer.java` | Use `processed_events` and upsert `responder_dispatches`. When a responder's existing dispatch is superseded by an assignment to another responder, set it to `REASSIGNED`. |
| `messaging/ResponderKafkaProducer.java` | Replace it with the outbox publisher plus `OutboxRelay`. |
| SSE (`ResponderNotificationHub`) | Push after commit. On (re)connect the inbox is loaded from `responder_dispatches`, so a responder who reconnects after a restart still sees active dispatches. |

---

## 6. What "logs" means, and where each lives

| Log | Service / table | Written when | Read by |
|---|---|---|---|
| Order status log | `order_service.order_status_history` | Every customer-visible status change | Customer order tracker, support |
| Decode log | `adapter.decode_log` | Every order event decoded | Audits of the covert code |
| **Incident log** | `command_center.incident_events` | Every incident state change, triage override, situation update, assignment, decline, timeout, archive/unarchive | Dispatcher incident detail view, after-action review |
| Incident notes | `command_center.incident_notes` | Customer instructions on each order; operator notes | Dispatcher |
| Dispatch assignment history | `command_center.dispatch_assignments` | Each offer and its outcome | Response-time metrics, reassignment logic |
| **Responder log (dispatcher view)** | `command_center.responder_state_log` | Responder state transitions | Dispatcher, availability reports |
| **Responder log (responder view)** | `responder.dispatch_status_history`, `responder.responder_presence_log` | Responder actions and duty/location reports | Responder app history, audits |

These are **business audit logs** in the database. They are separate from application logs (stdout), which keep logging IDs only.

---

## 7. Archiving completed and cancelled incidents

### 7.1 Rules

- **What can be archived:** incidents in `RESOLVED` or `CANCELLED` only. This is enforced by the `archived_only_when_closed` CHECK constraint and validated in the service, which returns `409 Conflict` otherwise.
- **What archiving does:** sets `archived_at`, `archived_by`, `archive_reason`, and appends an `ARCHIVED` row to `incident_events`. **Nothing is deleted or moved.** Notes, events and assignments stay linked by `incident_id`.
- **What archiving changes:**
  - The incident leaves the live dashboard (`GET /incidents`, Socket.IO snapshot) and appears under the Archive view.
  - It is never considered for situation-update matching. This is already true because it is closed.
  - All data stays readable through the archive endpoints.
- **Unarchive:** allowed for operators, for corrections. It clears the archive fields and writes `UNARCHIVED`. It does not reopen the incident; a closed incident stays closed. A follow-up order from the same user creates a new incident, which is the current behaviour.

### 7.2 How incidents get archived

1. **Manual:** an operator archives one or more closed incidents from the dashboard.
2. **Automatic:** `IncidentArchiveScheduler` (`@Scheduled(cron = "0 */5 * * * *")`) archives incidents where `closed_at < now() - app.archive.auto-after` (default `PT24H`, configurable; `0` disables it), in batches of 200 using `FOR UPDATE SKIP LOCKED`, with `archived_by = 'system'` and `archive_reason = 'AUTO_AFTER_CLOSE'`.

### 7.3 API (`command_center_service`, via `api-gateway` with the same dispatcher role as the existing `/api/v1/dispatch/**` routes)

| Method & path | Purpose |
|---|---|
| `POST /api/v1/dispatch/incidents/{id}/archive` body `{ "reason": "string?" }` | Archive one closed incident |
| `POST /api/v1/dispatch/incidents/archive` body `{ "incidentIds": [..], "reason": "string?" }` | Bulk archive; returns per-ID result |
| `POST /api/v1/dispatch/incidents/{id}/unarchive` | Restore to the active (closed) list |
| `GET  /api/v1/dispatch/incidents/archived?from=&to=&category=&priority=&outcome=RESOLVED\|CANCELLED&page=&size=` | Browse the archive (paginated, newest first) |
| `GET  /api/v1/dispatch/incidents/{id}` | Works for archived incidents too; response includes `archivedAt`, `archivedBy` |
| `GET  /api/v1/dispatch/incidents/{id}/events` | Full incident log, archived or not |

Socket.IO: emit `incident:archived` / `incident:unarchived` with `{ incidentId }` so open dashboards drop or restore the row.

`command_center_web_app`:
- An "Archive" button on closed incidents, plus bulk select.
- An "Archived" tab with filters.
- An incident detail drawer showing the `incident_events` timeline.
- Handle the new `CANCELLED` state and the two socket events in `useCommandCenterSocket.ts`.

### 7.4 Archiving in the other services (local, no cross-service calls)

Each service archives its own closed records on its own schedule. No new Kafka topic is needed, because every service already knows when its records finish:

| Service | Archivable when | Effect |
|---|---|---|
| `order_service` | Order is `DELIVERED` or `ORDER_CANCELLED` and `completed_at` is older than `app.archive.auto-after` | Hidden from the customer's order history list. See §11 (covertness). |
| `responder_service` | Dispatch is finished (`RESOLVED` / `DECLINED` / `REASSIGNED`) and older than the threshold | Hidden from the responder's inbox; kept in the database. |

### 7.5 Why a flag, not separate archive tables

- Logs, notes and assignments keep pointing at the same row, so there's no multi-table copy and no risk of half-moved data.
- Unarchive is a single `UPDATE`.
- Partial indexes (`WHERE archived_at IS NULL`) keep the live dashboard queries fast however large the archive grows.
- If the table gets very large (millions of rows), add **monthly range partitioning on `created_at`** or move archived rows to an `archive` schema. The API stays the same.

Retention and purge (permanently deleting old archived incidents) is **out of scope** and needs a policy decision (§11).

---

## 8. Implementation phases

Each phase can be merged on its own and leaves the system working.

| Phase | Scope | Done when |
|---|---|---|
| **0. Foundation** | `init-db.sql`, `start-all.sh`, POM dependencies, datasource and Flyway config in all four services, empty `V1__baseline.sql`, a Testcontainers base test class per service | All services boot against Postgres, and Flyway runs on startup |
| **1. `order_service`** | Tables from §5.1, `OrderStore`, idempotency in the database, `order_status_history`, outbox and relay, dispatch tracking in the database | Orders and statuses survive a restart; checkout with Kafka down still persists and publishes once Kafka returns |
| **2. Adapter** | `decode_log`, `user_safe_pins` (BCrypt), `processed_events`, outbox | Replaying `orders.placed` from offset 0 produces no duplicate `incidents.decoded` |
| **3a. Command center core** | `incidents`, `incident_events`, `incident_notes`, `dispatch_assignments`, `responder_units`, `responder_state_log`, `processed_events`, outbox, `CANCELLED` state, after-commit broadcasts | Restarting the command center mid-incident keeps the dashboard and the assignments |
| **3b. Ack timeout + DLQ review** | `AckTimeoutScheduler`, `dead_letter_events` (consumer on `incidents.decoded.dlq`) | An unanswered dispatch is reassigned after the timeout |
| **4. `responder_service`** | `responder_dispatches`, `dispatch_status_history`, `responder_presence(_log)`, outbox | A responder reconnecting after a restart sees active dispatches and their history |
| **5. Archiving** | Archive columns are already present from 3a/1/4; add endpoints, scheduler, socket events, web app Archive tab and incident log view | Closed incidents can be archived, browsed, unarchived; auto-archive runs |
| **6. Docs** | Update `CLAUDE.md` (tech stack, commands, database per service, `CANCELLED` state, archive), `README.md`, `project_apps_and_services_documentation.md`, Bruno collections for new endpoints | Docs match code |

There's no data migration, because there is no persisted data today.

---

## 9. Testing plan

All tests use Testcontainers Postgres, plus Testcontainers Kafka where messaging is involved.

| Test | Service | Checks |
|---|---|---|
| Restart durability | each | Create data, restart the Spring context against the same container, data is still there |
| Outbox under Kafka outage | order, responder, command center | Stop the Kafka container, place an order (HTTP 2xx, row persisted, outbox row unpublished), start Kafka, event is delivered exactly once to a test consumer |
| Duplicate event | each consumer | Deliver the same `eventId` twice: one state change, one log row |
| Crash between DB commit and offset commit | command center | Event redelivered after restart is skipped via `processed_events` |
| One open incident per victim | command center | Two concurrent `orders.placed` for the same user: one incident, the second becomes a situation update |
| Responder double-booking | command center | Two incidents racing for one AVAILABLE responder: only one reservation succeeds |
| Ack timeout | command center | Offer with a 1 s timeout and no response: `ACK_TIMEOUT` logged, next responder offered |
| Cancellation | command center | Verified cancel gives `CANCELLED` (not `RESOLVED`), responder released, `CANCELLED` event logged |
| Archive rules | command center | Archiving an open incident returns 409; archiving a closed one hides it from `/incidents` and shows it in `/incidents/archived`; unarchive restores it; auto-archive respects the threshold |
| Incident log completeness | command center | Full happy path NEW → RESOLVED produces the expected ordered `incident_events` sequence |
| Covertness | order | No decoded vocabulary (categories, priorities, flags) in `order_db` schema or API responses |
| Privacy | all | Log-capture test: no phone, address or name strings in application logs during an end-to-end run |

---

## 10. Configuration reference (new properties)

```yaml
spring:
  datasource:
    url: ${DB_URL:jdbc:postgresql://localhost:5432/command_center_db}
    username: ${DB_USERNAME:command_center_svc}
    password: ${DB_PASSWORD:command_center_svc}
    hikari:
      maximum-pool-size: 10
  jpa:
    hibernate:
      ddl-auto: validate
    open-in-view: false
    properties:
      hibernate.jdbc.time_zone: UTC
  flyway:
    enabled: true
  kafka:
    listener:
      ack-mode: record          # commit after the @Transactional listener returns

app:
  outbox:
    poll-interval: 200ms
    batch-size: 100
    publish-timeout: 10s
    retain-published: P7D
    stale-alert-after: 30s
  processed-events:
    retain: P30D
  dispatch:
    ack-timeout: 90s            # command_center_service only
  archive:
    auto-after: PT24H           # 0 disables auto-archive
    batch-size: 200
```

---

## 11. Open decisions

1. **Customer order history after archiving.** Hiding archived orders from `pizza_app` history reduces what someone looking at the user's phone could see, which helps covertness. But a user may expect to see past orders. Recommendation: hide archived orders by default.
2. **Retention and purge.** How long to keep archived incidents and PII (subject name, phone, address, emergency contact) before deleting or anonymising them. This needs a policy owner. Suggested start: anonymise subject PII 1 year after archive, keep the anonymised incident log.
3. **PII encryption at rest.** Volume or disk encryption is enough for local development. For anything beyond that, consider application-level encryption of `victim_phone`, `home_address`, `emergency_contact` and `subject` (e.g. Spring Vault Transit or an AES `AttributeConverter`). This affects searchability, so decide before Phase 3a ships beyond development.
4. **Cross-service archive signal.** Section 7.4 has each service archive on its own clock. If the business later needs an archive in the command center to immediately archive the matching order and dispatches, add an `incidents.archived` topic. Under the `CLAUDE.md` rule this is justified only once a second consumer needs it.
5. **Ack timeout value.** 90 s is a placeholder; choose it with the dispatch stakeholders.
6. **Single vs multiple command center instances.** The plan is safe for multiple instances (row locks, `SKIP LOCKED`, `@Version`, unique indexes). The `synchronized` methods can then be removed, but that should be load-tested first.
