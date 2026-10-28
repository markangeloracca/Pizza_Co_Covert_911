# Pizza Co. Technical Kafka Implementation Plan

## 1. Architecture Overview

Pizza Co. relies on an event-driven architecture powered by **Apache Kafka (KRaft mode)** to decouple the covert customer-facing ordering layer from the internal emergency decoding and responder dispatch pipeline. Microservices never make synchronous HTTP calls to one another for business workflows; all state transitions flow through durable Kafka topics.

```
┌───────────────┐  produce          ┌────────────────────────┐
│ order_service │ ────────────────> │ orders.placed          │
│ (Port 8082)   │                   └───────────┬────────────┘
└───────▲───────┘                               │ consume (order-incident-adapter-group)
        │                                       ▼
        │                           ┌────────────────────────────────┐  fail   ┌───────────────────┐
        │                           │ order_incident_adapter_service │ ──────> │ orders.placed.dlq │
        │                           │ (Port 8083)                    │         └───────────────────┘
        │                           └───────────┬────────────────────┘
        │                                       │ produce
        │                                       ▼
        │                           ┌────────────────────────┐
        │                           │ incidents.decoded      │
        │                           └───────────┬────────────┘
        │                                       │ consume (command-center-dispatch-group)
        │                                       ▼
        │  consume                  ┌────────────────────────┐  fail   ┌───────────────────────┐
        │  dispatches.assigned      │ command_center_service │ ──────> │ incidents.decoded.dlq │
        └────────────────────────── │ (Port 8084)            │         └───────────────────────┘
        │  produce                  └───────────▲────────────┘
        │  responders.presence-updated          │
        │  dispatches.status-changed            │
        └───────────────────────────────────────┘
```

### Deployment Topology (Local Development)

- **Broker Mode:** Apache Kafka `3.8.0` running in **KRaft mode** (`broker,controller` in a single container, no ZooKeeper dependency).
- **Dual Listeners:**
  - `HOST://localhost:9092`: Used by Spring Boot microservices (`order_service`, `order_incident_adapter_service`, `command_center_service`) running directly on the host machine.
  - `INTERNAL://kafka:29092`: Used by containers inside the Docker network (`kafka-init`, `kafka-ui`).
  - `CONTROLLER://kafka:9093`: Internal KRaft quorum controller listener.
- **Auto-Creation Disabled:** `KAFKA_AUTO_CREATE_TOPICS_ENABLE: "false"` is enforced so topic name typos fail fast instead of silently creating misconfigured topics.

---

## 2. Kafka Topic Specifications

All topics use `<entity-plural>.<past-tense-event>` naming (lowercase, dots separating hierarchy levels, hyphens within words, and `.dlq` for dead-letter queues).

| Topic Name | Partitions | Replication Factor | Cleanup Policy | Message Key | Producer | Consumer (`group-id`) | Purpose |
| :--- | :---: | :---: | :---: | :--- | :--- | :--- | :--- |
| `orders.placed` | `3` | `1` | `delete` | `userId` | `order_service` | `order_incident_adapter_service` (`order-incident-adapter-group`) | Carries raw covert order lifecycle events (`ORDER_PLACED`, `ORDER_MODIFIED`, `ORDER_CANCEL_REQUESTED`). Keyed by `userId` to guarantee strict chronological ordering per customer. |
| `orders.placed.dlq` | `3` | `1` | `delete` | `userId` | `order_incident_adapter_service` | Manual / Operator Review | Dead-letter queue for `orders.placed` events that fail deserialization or exhaust retry attempts. |
| `incidents.decoded` | `3` | `1` | `delete` | `userId` (`victimId`) | `order_incident_adapter_service` | `command_center_service` (`command-center-dispatch-group`) | Carries decoded emergency incident payloads (`INCIDENT_DECODED`). Preserves `userId` partitioning so follow-up updates and duress cancellations arrive in order. |
| `incidents.decoded.dlq` | `3` | `1` | `delete` | `userId` | `command_center_service` | Manual / Operator Review | Dead-letter queue for `incidents.decoded` events that fail processing in the command center. |
| `responders.presence-updated` | `3` | `1` | `compact` | `responderId` | `responder_service` | `command_center_service` (`command-center-dispatch-group`) | Log-compacted stream of responder duty status (`AVAILABLE`, `OFF_DUTY`) and GPS coordinates. Compaction retains the latest state per `responderId`. |
| `dispatches.assigned` | `3` | `1` | `delete` | `incidentId` | `command_center_service` | `responder_service` (`responder-service-dispatch-group`), `order_service` (`order-service-tracker-group`) | Notifies `responder_service` that a responder has been assigned to an incident so it can push the dispatch to `responder_web_app`; `order_service` advances the pizza tracker status. |
| `dispatches.status-changed` | `3` | `1` | `delete` | `incidentId` | `responder_service` | `command_center_service` (`command-center-dispatch-group`), `order_service` (`order-service-tracker-group`) | Carries responder status transitions (`ACCEPTED`, `DECLINED`, `EN_ROUTE`, `ON_SCENE`, `RESOLVED`). |

---

## 3. Prompts to Generate the Docker Compose File

Use either of the following prompts with an LLM or code generator to produce `infra/docker-compose.yml`.

### Prompt A: Full Pizza Co. Backing Infrastructure (Kafka + Topic Init + Kafka UI + Postgres + Redis)

```text
Generate a production-quality local development `infra/docker-compose.yml` file with Compose project name `pizza-co` for a Spring Boot microservice monorepo where the Spring Boot apps run on the host machine and connect to backing containers over localhost.

Include the following services:
1. `kafka` (image `apache/kafka:3.8.0`, container_name `pizza-co-kafka`, hostname `kafka`):
   - Single-node KRaft mode (`KAFKA_NODE_ID=1`, `KAFKA_PROCESS_ROLES=broker,controller`, `CLUSTER_ID=pZc0LocalKRaftCluster1`, `KAFKA_CONTROLLER_QUORUM_VOTERS=1@kafka:9093`).
   - Dual client listeners:
     - `HOST://0.0.0.0:9092` advertised as `HOST://localhost:9092` (mapped to host port `9092:9092`) for host Spring Boot services.
     - `INTERNAL://0.0.0.0:29092` advertised as `INTERNAL://kafka:29092` for inter-container communication.
     - `CONTROLLER://0.0.0.0:9093` for KRaft controller quorum.
   - Single-node replication settings: `KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1`, `KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR=1`, `KAFKA_TRANSACTION_STATE_LOG_MIN_ISR=1`, `KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS=0`.
   - Disable automatic topic creation (`KAFKA_AUTO_CREATE_TOPICS_ENABLE="false"`).
   - Persist data in named volume `kafka-data` mounted at `/var/lib/kafka/data`.
   - Add a healthcheck running `/opt/kafka/bin/kafka-broker-api-versions.sh --bootstrap-server localhost:9092` every 10s (timeout 10s, retries 12, start_period 15s).

2. `kafka-init` (image `apache/kafka:3.8.0`, container_name `pizza-co-kafka-init`):
   - One-shot container (`restart: "no"`) that waits for `kafka` to be healthy (`depends_on: kafka: condition: service_healthy`).
   - Connects to `kafka:29092` and idempotently creates (`--create --if-not-exists --partitions 3 --replication-factor 1`) these 7 topics:
     - `orders.placed`
     - `orders.placed.dlq`
     - `incidents.decoded`
     - `incidents.decoded.dlq`
     - `responders.presence-updated` (with `--config cleanup.policy=compact`)
     - `dispatches.assigned`
     - `dispatches.status-changed`
   - Prints the list of topics before exiting.

3. `kafka-ui` (image `provectuslabs/kafka-ui:v0.7.2`, container_name `pizza-co-kafka-ui`):
   - Depends on `kafka` being healthy.
   - Maps host port `8090:8080`.
   - Connects to cluster `pizza-co-local` at `kafka:29092` with `DYNAMIC_CONFIG_ENABLED="false"`.

4. `postgres` (image `postgres:16-alpine`, container_name `pizza-co-postgres`):
   - Maps `${POSTGRES_PORT:-5432}:5432`, user/password `pizzaco`, default db `postgres`.
   - Mounts `./postgres/init-db.sql:/docker-entrypoint-initdb.d/init-db.sql:ro` and named volume `postgres-data`.
   - Healthcheck verifying `pg_isready` against `auth_db` and `order_db`.

5. `redis` (image `redis:7-alpine`, container_name `pizza-co-redis`):
   - Maps `6379:6379`, mounts named volume `redis-data`, and includes a `redis-cli ping` healthcheck.
```

### Prompt B: Standalone Kafka-Only Deployment (`kafka`, `kafka-init`, `kafka-ui`)

```text
Generate a Docker Compose file (`docker-compose.kafka.yml`) that deploys Apache Kafka 3.8.0 in KRaft mode (no ZooKeeper) for local Spring Boot development.
- Configure two listeners: `HOST://localhost:9092` (exposed on port 9092 for host applications) and `INTERNAL://kafka:29092` (for containers).
- Set `KAFKA_AUTO_CREATE_TOPICS_ENABLE: "false"`, replication factors to 1, and add a broker healthcheck using `kafka-broker-api-versions.sh`.
- Add a one-shot `kafka-init` service that waits for `kafka` to become healthy and creates 7 topics (`orders.placed`, `orders.placed.dlq`, `incidents.decoded`, `incidents.decoded.dlq`, `dispatches.assigned`, `dispatches.status-changed`, and compacted topic `responders.presence-updated`) with 3 partitions and replication factor 1.
- Add `provectuslabs/kafka-ui:v0.7.2` on port `8090:8080` connected to `kafka:29092`.
```

---

## 4. Reference `infra/docker-compose.yml` Configuration

Save the following configuration to `infra/docker-compose.yml`:

```yaml
# Local backing infrastructure for the Spring Boot services.
# The services themselves run on the host (IntelliJ or a terminal), not here.
#
#   docker compose -f infra/docker-compose.yml up -d
#   docker compose -f infra/docker-compose.yml down       # stop, keep data
#   docker compose -f infra/docker-compose.yml down -v    # stop and wipe data
#
# Host ports: Kafka 9092, Kafka UI 8090, Postgres 5432 (or $POSTGRES_PORT), Redis 6379.
name: pizza-co

services:
  kafka:
    image: apache/kafka:3.8.0
    container_name: pizza-co-kafka
    hostname: kafka
    ports:
      - "9092:9092"
    environment:
      CLUSTER_ID: "pZc0LocalKRaftCluster1"
      KAFKA_NODE_ID: 1
      KAFKA_PROCESS_ROLES: broker,controller
      KAFKA_CONTROLLER_QUORUM_VOTERS: 1@kafka:9093
      # Two client listeners:
      #   HOST     -> localhost:9092, for apps running on the host machine
      #   INTERNAL -> kafka:29092, for other containers (kafka-init, kafka-ui)
      KAFKA_LISTENERS: HOST://0.0.0.0:9092,INTERNAL://0.0.0.0:29092,CONTROLLER://0.0.0.0:9093
      KAFKA_ADVERTISED_LISTENERS: HOST://localhost:9092,INTERNAL://kafka:29092
      KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: HOST:PLAINTEXT,INTERNAL:PLAINTEXT,CONTROLLER:PLAINTEXT
      KAFKA_INTER_BROKER_LISTENER_NAME: INTERNAL
      KAFKA_CONTROLLER_LISTENER_NAMES: CONTROLLER
      # Single node, so every internal topic has one replica.
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 1
      KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR: 1
      KAFKA_TRANSACTION_STATE_LOG_MIN_ISR: 1
      KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS: 0
      # Topics are created by kafka-init only, so a typo fails fast.
      KAFKA_AUTO_CREATE_TOPICS_ENABLE: "false"
      KAFKA_LOG_DIRS: /var/lib/kafka/data
    volumes:
      - kafka-data:/var/lib/kafka/data
    healthcheck:
      test: ["CMD-SHELL", "/opt/kafka/bin/kafka-broker-api-versions.sh --bootstrap-server localhost:9092 > /dev/null 2>&1"]
      interval: 10s
      timeout: 10s
      retries: 12
      start_period: 15s

  # One-shot: creates every topic in the Kafka topics table, then exits.
  kafka-init:
    image: apache/kafka:3.8.0
    container_name: pizza-co-kafka-init
    depends_on:
      kafka:
        condition: service_healthy
    restart: "no"
    entrypoint: ["/bin/sh", "-c"]
    command:
      - |
        set -e
        BIN=/opt/kafka/bin
        BS=kafka:29092
        create() {
          $$BIN/kafka-topics.sh --bootstrap-server $$BS --create --if-not-exists \
            --partitions 3 --replication-factor 1 --topic "$$@"
        }
        create orders.placed
        create orders.placed.dlq
        create incidents.decoded
        create incidents.decoded.dlq
        create responders.presence-updated --config cleanup.policy=compact
        create dispatches.assigned
        create dispatches.status-changed
        echo "Topics:"
        $$BIN/kafka-topics.sh --bootstrap-server $$BS --list

  kafka-ui:
    image: provectuslabs/kafka-ui:v0.7.2
    container_name: pizza-co-kafka-ui
    depends_on:
      kafka:
        condition: service_healthy
    ports:
      - "8090:8080"
    environment:
      KAFKA_CLUSTERS_0_NAME: pizza-co-local
      KAFKA_CLUSTERS_0_BOOTSTRAPSERVERS: kafka:29092
      DYNAMIC_CONFIG_ENABLED: "false"

  postgres:
    image: postgres:16-alpine
    container_name: pizza-co-postgres
    ports:
      - "${POSTGRES_PORT:-5432}:5432"
    environment:
      POSTGRES_USER: pizzaco
      POSTGRES_PASSWORD: pizzaco
      POSTGRES_DB: postgres
    volumes:
      - ./postgres/init-db.sql:/docker-entrypoint-initdb.d/init-db.sql:ro
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U pizzaco -d auth_db && pg_isready -U pizzaco -d order_db"]
      interval: 5s
      timeout: 5s
      retries: 10

  redis:
    image: redis:7-alpine
    container_name: pizza-co-redis
    ports:
      - "6379:6379"
    volumes:
      - redis-data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 10

volumes:
  kafka-data:
  postgres-data:
  redis-data:
```

---

## 5. Topic Creation Script & Step-by-Step Instructions

### Option A: Automatic Creation via `kafka-init` (Recommended)

When you start the Docker Compose stack, the `kafka-init` service automatically waits for `pizza-co-kafka` to pass its health check, creates all 7 topics idempotently, prints the topic list to its container logs, and exits with code `0`.

```bash
# 1. Start the infrastructure in detached mode
docker compose -f infra/docker-compose.yml up -d

# 2. Verify container status (kafka should be "healthy", kafka-init should be "Exited (0)")
docker compose -f infra/docker-compose.yml ps -a

# 3. Inspect kafka-init logs to confirm all 7 topics were created
docker logs pizza-co-kafka-init
```

### Option B: Standalone Topic Setup Script (`infra/create-kafka-topics.sh`)

If you are running a standalone Kafka container or need to re-create/verify topics manually from your terminal without restarting Compose, use the script below.

Save as `infra/create-kafka-topics.sh` and make it executable (`chmod +x infra/create-kafka-topics.sh`):

```bash
#!/usr/bin/env bash
set -euo pipefail

CONTAINER_NAME="${KAFKA_CONTAINER:-pizza-co-kafka}"
BOOTSTRAP_SERVER="${KAFKA_BOOTSTRAP:-localhost:9092}"
KAFKA_BIN="/opt/kafka/bin"
PARTITIONS="${PARTITIONS:-3}"
REPLICATION_FACTOR="${REPLICATION_FACTOR:-1}"

echo "==> Waiting for Kafka broker in container '${CONTAINER_NAME}' (${BOOTSTRAP_SERVER})..."
until docker exec "${CONTAINER_NAME}" "${KAFKA_BIN}/kafka-broker-api-versions.sh" \
  --bootstrap-server "${BOOTSTRAP_SERVER}" > /dev/null 2>&1; do
  echo "    Broker not ready yet, retrying in 2s..."
  sleep 2
done
echo "==> Kafka broker is online."

create_topic() {
  local topic_name="$1"
  shift
  echo "==> Creating topic: ${topic_name}"
  docker exec "${CONTAINER_NAME}" "${KAFKA_BIN}/kafka-topics.sh" \
    --bootstrap-server "${BOOTSTRAP_SERVER}" \
    --create \
    --if-not-exists \
    --partitions "${PARTITIONS}" \
    --replication-factor "${REPLICATION_FACTOR}" \
    --topic "${topic_name}" \
    "$@"
}

# Standard event & DLQ topics (cleanup.policy=delete)
create_topic "orders.placed"
create_topic "orders.placed.dlq"
create_topic "incidents.decoded"
create_topic "incidents.decoded.dlq"
create_topic "dispatches.assigned"
create_topic "dispatches.status-changed"

# Log-compacted topic for latest responder presence & GPS location
create_topic "responders.presence-updated" --config cleanup.policy=compact

echo ""
echo "==> Provisioned Kafka Topics:"
docker exec "${CONTAINER_NAME}" "${KAFKA_BIN}/kafka-topics.sh" \
  --bootstrap-server "${BOOTSTRAP_SERVER}" \
  --list

echo ""
echo "==> Topic Details Verification:"
for topic in \
  orders.placed \
  orders.placed.dlq \
  incidents.decoded \
  incidents.decoded.dlq \
  responders.presence-updated \
  dispatches.assigned \
  dispatches.status-changed; do
  docker exec "${CONTAINER_NAME}" "${KAFKA_BIN}/kafka-topics.sh" \
    --bootstrap-server "${BOOTSTRAP_SERVER}" \
    --describe \
    --topic "${topic}"
done

echo "==> All Pizza Co. Kafka topics are ready."
```

---

## 6. Verification & End-to-End Smoke Testing Commands

### 1. List and Describe Topics from the Host CLI

```bash
# List all topics
docker exec -it pizza-co-kafka /opt/kafka/bin/kafka-topics.sh \
  --bootstrap-server localhost:9092 --list

# Verify partition count (3) and log compaction on responders.presence-updated
docker exec -it pizza-co-kafka /opt/kafka/bin/kafka-topics.sh \
  --bootstrap-server localhost:9092 --describe --topic responders.presence-updated
```

### 2. Inspect via Kafka UI (Browser)

Open **`http://localhost:8090`** in your browser to view the `pizza-co-local` cluster, inspect topic partitions, browse live messages, and monitor consumer group lag.

### 3. Publish a Test Covert Order (`orders.placed`)

```bash
docker exec -i pizza-co-kafka /opt/kafka/bin/kafka-console-producer.sh \
  --bootstrap-server localhost:9092 \
  --topic orders.placed \
  --property parse.key=true \
  --property key.separator='|' << 'EOF'
00000000-0000-0000-0000-000000000001|{"eventId":"11111111-1111-1111-1111-111111111111","eventType":"ORDER_PLACED","occurredAt":"2026-10-27T00:00:00Z","orderId":"22222222-2222-2222-2222-222222222222","orderType":"DELIVERY","user":{"userId":"00000000-0000-0000-0000-000000000001","name":"Test User","phone":"+15555550100","homeAddress":"1 Test St"},"location":{"lat":51.05,"lng":-114.08,"accuracyMeters":5,"capturedAt":"2026-10-27T00:00:00Z"},"items":[{"menuItemId":"SUPREME_SPECIAL","quantity":1,"size":"LARGE","crust":"STUFFED","addOns":[],"extras":[]}],"addOns":["DIP_CREAMY_GARLIC","BEV_SPRITE_2L"],"notes":"Leave at door, please do not knock loudly."}
EOF
```

### 4. Consume Decoded Incidents (`incidents.decoded`)

```bash
docker exec -it pizza-co-kafka /opt/kafka/bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic incidents.decoded \
  --from-beginning \
  --property print.key=true \
  --property print.timestamp=true
```

### 5. Monitor Consumer Group Offset Lag

```bash
docker exec -it pizza-co-kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 \
  --describe --all-groups
```

---

## 7. Spring Boot Kafka Implementation Checklist

Each Spring Boot service (`order_service`, `order_incident_adapter_service`, `command_center_service`) is pre-configured in its `src/main/resources/application.yml` to connect to `localhost:9092`. When implementing the Java producers and consumers, adhere to these implementation requirements:

1. **Producer Guarantees:**
   - Set `acks: all`, `retries: 3`, and `enable.idempotence: true` so no emergency order event is lost in transit.
   - Disable Spring type headers (`spring.json.add.type.headers: false`) so services remain decoupled from each other's internal Java package names and bind strictly to the JSON schemas (`shared/schemas/*.schema.json`).
   - Always pass the required message key (`userId` for `orders.placed` and `incidents.decoded`; `responderId` for `responders.presence-updated`; `incidentId` for `dispatches.*`) in `KafkaTemplate.send(topic, key, payload)`.

2. **Consumer Resilience & Dead-Letter Routing:**
   - Wrap `JsonDeserializer` inside `ErrorHandlingDeserializer` so poison-pill/malformed JSON messages do not trap a consumer partition in an infinite loop.
   - Configure a `DefaultErrorHandler` with a `FixedBackOff` or `ExponentialBackOff` and a `DeadLetterPublishingRecoverer` that routes failed records to `<topic>.dlq` (`orders.placed.dlq` / `incidents.decoded.dlq`) instead of Spring Kafka's default `.DLT` suffix:
     ```java
     DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(
         kafkaTemplate,
         (record, ex) -> new TopicPartition(record.topic() + ".dlq", record.partition())
     );
     ```
   - Disable auto-commit (`enable-auto-commit: false`) so offsets are committed only after the message is decoded/processed or safely written to the `.dlq` topic.
   - Deduplicate incoming events by `eventId` to guarantee idempotent at-least-once processing.
