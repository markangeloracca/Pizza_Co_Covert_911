#!/usr/bin/env bash
# ==============================================================================
# Pizza Co. Full-Stack Launcher (`start-all.sh`)
# ==============================================================================
# Starts (or stops/checks status of) the entire Pizza Co. platform:
#   1. Docker Infrastructure: Kafka (KRaft) + kafka-init + Kafka UI + Postgres + Redis + Keycloak
#   2. Keycloak Realm & User Provisioning (pizza-co realm + 12 users)
#   3. Service Discovery: eureka-server (port 8761)
#   4. Backend Microservices:
#      - order_service (port 8082, Swagger UI enabled)
#      - order_incident_adapter_service (port 8083, Swagger UI enabled)
#      - command_center_service (port 8084)
#      - responder_service (port 8086, Swagger UI enabled)
#      - api-gateway (port 8080)
#   5. Frontend Applications:
#      - command_center_web_app (Vite React, port 5173)
#      - responder_web_app (Vite React, port 5174)
#      - order_app (Expo React Native Metro bundler, port 8085)
#
# Usage:
#   ./start-all.sh          # Start all infrastructure, backend services, and frontends
#   ./start-all.sh stop     # Stop all running apps and Docker containers
#   ./start-all.sh status   # Display health/running status of every component
# ==============================================================================

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_DIR="${ROOT_DIR}/.pids"
LOG_DIR="${ROOT_DIR}/.logs"
COMPOSE_FILE="${ROOT_DIR}/infra/docker-compose.yml"

mkdir -p "${PID_DIR}" "${LOG_DIR}"

# ------------------------------------------------------------------------------
# Auto-detect JAVA_HOME (Java 17 preferred) and Maven binary
# ------------------------------------------------------------------------------
resolve_java_home() {
  if [[ -n "${JAVA_HOME:-}" && -x "${JAVA_HOME}/bin/java" ]]; then
    return 0
  fi
  if [[ -d "/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home" ]]; then
    export JAVA_HOME="/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home"
  elif [[ -d "/Library/Java/JavaVirtualMachines/openjdk-17.jdk/Contents/Home" ]]; then
    export JAVA_HOME="/Library/Java/JavaVirtualMachines/openjdk-17.jdk/Contents/Home"
  elif command -v /usr/libexec/java_home > /dev/null 2>&1; then
    export JAVA_HOME="$(/usr/libexec/java_home -v 17 2>/dev/null || /usr/libexec/java_home 2>/dev/null || true)"
  fi
}

resolve_maven_cmd() {
  local service_dir="$1"
  if command -v mvn > /dev/null 2>&1; then
    command -v mvn
  elif [[ -x "/opt/homebrew/bin/mvn" ]]; then
    echo "/opt/homebrew/bin/mvn"
  elif [[ -x "${service_dir}/mvnw" ]]; then
    echo "${service_dir}/mvnw"
  else
    echo "mvn"
  fi
}

wait_for_http() {
  local name="$1"
  local url="$2"
  local max_wait_sec="${3:-90}"
  local elapsed=0

  printf "    Waiting for %-32s (%s) " "${name}" "${url}"
  until curl -fsS "${url}" > /dev/null 2>&1; do
    if (( elapsed >= max_wait_sec )); then
      echo " [TIMEOUT after ${max_wait_sec}s - check ${LOG_DIR}/${name}.log]"
      return 0
    fi
    printf "."
    sleep 2
    elapsed=$((elapsed + 2))
  done
  echo " [READY]"
}

is_port_listening() {
  local port="$1"
  lsof -iTCP:"${port}" -sTCP:LISTEN -P -n > /dev/null 2>&1
}

remove_existing_containers() {
  local containers=(
    "pizza-co-kafka-init"
    "pizza-co-kafka-ui"
    "pizza-co-kafka"
    "pizza-co-keycloak"
    "pizza-co-postgres"
    "pizza-co-redis"
  )

  for container in "${containers[@]}"; do
    if docker ps -a --format '{{.Names}}' 2>/dev/null | grep -qx "${container}"; then
      echo "    Removing existing container '${container}' so it can be replaced by a fresh instance..."
      docker rm -f "${container}" > /dev/null 2>&1 || true
    fi
  done
}

ensure_postgres_databases() {
  echo "==> Ensuring PostgreSQL databases (keycloak_db, auth_db, order_db, command_center_db, responder_db, live_location_db) exist..."
  until docker exec pizza-co-postgres pg_isready -U pizzaco -d postgres > /dev/null 2>&1; do
    sleep 1
  done

  for db in keycloak_db auth_db order_db command_center_db responder_db live_location_db; do
    docker exec pizza-co-postgres psql -U pizzaco -d postgres -tc \
      "SELECT 1 FROM pg_database WHERE datname = '${db}'" | grep -q 1 \
      || docker exec pizza-co-postgres psql -U pizzaco -d postgres -c "CREATE DATABASE ${db};" > /dev/null
  done
}

start_spring_service() {
  local name="$1"
  local dir="${ROOT_DIR}/$2"
  local port="$3"
  local extra_args="${4:-}"
  local pid_file="${PID_DIR}/${name}.pid"
  local log_file="${LOG_DIR}/${name}.log"

  if is_port_listening "${port}"; then
    echo "==> ${name} is already listening on port ${port}."
    return 0
  fi

  local mvn_bin
  mvn_bin="$(resolve_maven_cmd "${dir}")"

  echo "==> Starting ${name} on port ${port} (logs: .logs/${name}.log)..."
  (
    cd "${dir}"
    nohup "${mvn_bin}" spring-boot:run ${extra_args} > "${log_file}" 2>&1 &
    echo $! > "${pid_file}"
  )
}

# True when a frontend's installed packages are missing or older than its
# lockfile, e.g. after a pull that added a dependency. npm records the installed
# tree in node_modules/.package-lock.json, so comparing the two is enough.
needs_npm_install() {
  local dir="$1"
  [[ ! -d "${dir}/node_modules" ]] && return 0
  [[ ! -f "${dir}/node_modules/.package-lock.json" ]] && return 0
  [[ "${dir}/package-lock.json" -nt "${dir}/node_modules/.package-lock.json" ]] && return 0
  return 1
}

start_vite_app() {
  local name="$1"
  local dir="${ROOT_DIR}/$2"
  local port="$3"
  local pid_file="${PID_DIR}/${name}.pid"
  local log_file="${LOG_DIR}/${name}.log"

  if is_port_listening "${port}"; then
    echo "==> ${name} is already listening on port ${port}."
    return 0
  fi

  if needs_npm_install "${dir}"; then
    echo "==> Installing npm dependencies for ${name}..."
    (cd "${dir}" && npm install > "${LOG_DIR}/${name}-npm-install.log" 2>&1)
  fi

  echo "==> Starting ${name} on http://localhost:${port} (logs: .logs/${name}.log)..."
  (
    cd "${dir}"
    nohup npm run dev -- --port "${port}" > "${log_file}" 2>&1 &
    echo $! > "${pid_file}"
  )
}

start_order_app() {
  local name="order_app"
  local dir="${ROOT_DIR}/order_app"
  local port="${ORDER_APP_PORT:-8085}"
  local pid_file="${PID_DIR}/${name}.pid"
  local log_file="${LOG_DIR}/${name}.log"

  if is_port_listening "${port}"; then
    echo "==> ${name} is already listening on port ${port}."
    return 0
  fi

  if needs_npm_install "${dir}"; then
    echo "==> Installing npm dependencies for ${name}..."
    (cd "${dir}" && npm install > "${LOG_DIR}/${name}-npm-install.log" 2>&1)
  fi

  # Metro dev server (not --web): the app depends on native-only modules (expo-maps,
  # Stripe Identity) that do not render in a browser. Press i / a in the log, or scan
  # the QR, to open the development build.
  #
  # --port is mandatory: Expo's default 8081 is Keycloak's host port.
  echo "==> Starting ${name} (Expo Metro) on http://localhost:${port} (logs: .logs/${name}.log)..."
  (
    cd "${dir}"
    CI=1 nohup npx expo start --port "${port}" > "${log_file}" 2>&1 &
    echo $! > "${pid_file}"
  )
}

stop_process_by_pid_or_port() {
  local name="$1"
  local port="$2"
  local pid_file="${PID_DIR}/${name}.pid"

  if [[ -f "${pid_file}" ]]; then
    local pid
    pid="$(cat "${pid_file}")"
    if kill -0 "${pid}" > /dev/null 2>&1; then
      echo "==> Stopping ${name} (PID ${pid})..."
      kill "${pid}" > /dev/null 2>&1 || true
    fi
    rm -f "${pid_file}"
  fi

  local port_pids
  port_pids="$(lsof -tiTCP:"${port}" -sTCP:LISTEN 2>/dev/null || true)"
  if [[ -n "${port_pids}" ]]; then
    echo "==> Releasing port ${port} for ${name} (PIDs: ${port_pids//$'\n'/ })..."
    kill ${port_pids} > /dev/null 2>&1 || true
  fi

  local elapsed=0
  while is_port_listening "${port}" && (( elapsed < 15 )); do
    sleep 1
    elapsed=$((elapsed + 1))
  done

  if is_port_listening "${port}"; then
    port_pids="$(lsof -tiTCP:"${port}" -sTCP:LISTEN 2>/dev/null || true)"
    if [[ -n "${port_pids}" ]]; then
      echo "==> Force-killing ${name} on port ${port} (PIDs: ${port_pids//$'\n'/ })..."
      kill -9 ${port_pids} > /dev/null 2>&1 || true
      sleep 1
    fi
  fi
}

stop_all() {
  echo "=============================================================================="
  echo " Stopping All Pizza Co. Services, Frontends, and Docker Containers"
  echo "=============================================================================="

  stop_process_by_pid_or_port "order_app" "${ORDER_APP_PORT:-8085}"
  stop_process_by_pid_or_port "responder_web_app" "5174"
  stop_process_by_pid_or_port "command_center_web_app" "5173"
  stop_process_by_pid_or_port "api-gateway" "8080"
  stop_process_by_pid_or_port "live_location_service" "8087"
  stop_process_by_pid_or_port "responder_service" "8086"
  stop_process_by_pid_or_port "command_center_service" "8084"
  stop_process_by_pid_or_port "order_incident_adapter_service" "8083"
  stop_process_by_pid_or_port "order_service" "8082"
  stop_process_by_pid_or_port "eureka-server" "8761"

  if [[ -f "${COMPOSE_FILE}" ]] && command -v docker > /dev/null 2>&1; then
    echo "==> Stopping Docker Compose stack (${COMPOSE_FILE})..."
    docker compose -f "${COMPOSE_FILE}" down --remove-orphans || true
    remove_existing_containers
  fi

  echo "==> All Pizza Co. services stopped."
}

print_status() {
  echo "=============================================================================="
  echo " Pizza Co. Platform Status"
  echo "=============================================================================="
  printf "%-32s %-10s %-12s %s\n" "COMPONENT" "PORT" "STATUS" "URL"
  echo "------------------------------------------------------------------------------"

  check_row() {
    local label="$1"
    local port="$2"
    local url="$3"
    local status="STOPPED"
    if is_port_listening "${port}"; then
      status="RUNNING"
    fi
    printf "%-32s %-10s %-12s %s\n" "${label}" "${port}" "${status}" "${url}"
  }

  check_row "PostgreSQL (Docker)"            "${POSTGRES_PORT:-5432}" "jdbc:postgresql://localhost:${POSTGRES_PORT:-5432}/"
  check_row "Redis (Docker)"                 "6379"                   "redis://localhost:6379"
  check_row "Apache Kafka (KRaft Docker)"    "9092"                   "localhost:9092"
  check_row "Kafka UI (Docker)"              "8090"                   "http://localhost:8090"
  check_row "Keycloak IAM (Docker)"          "${KEYCLOAK_PORT:-8081}" "http://localhost:${KEYCLOAK_PORT:-8081}"
  check_row "Eureka Discovery Server"        "8761"                   "http://localhost:8761"
  check_row "API Gateway"                    "8080"                   "http://localhost:8080"
  check_row "Order Service (+ Swagger)"      "8082"                   "http://localhost:8082/swagger-ui.html"
  check_row "Incident Adapter (+ Swagger)"   "8083"                   "http://localhost:8083/swagger-ui.html"
  check_row "Command Center Service"         "8084"                   "http://localhost:8084/actuator/health"
  check_row "Responder Service (+ Swagger)"  "8086"                   "http://localhost:8086/swagger-ui.html"
  check_row "Live Location Service (+Swag)"  "8087"                   "http://localhost:8087/swagger-ui.html"
  check_row "Command Center Web App"         "5173"                   "http://localhost:5173"
  check_row "Responder Web App"              "5174"                   "http://localhost:5174"
  check_row "Order App (Expo Metro)"          "${ORDER_APP_PORT:-8085}" "http://localhost:${ORDER_APP_PORT:-8085}"
  echo "=============================================================================="
}

start_all() {
  resolve_java_home
  echo "=============================================================================="
  echo " Starting Pizza Co. Platform"
  echo " JAVA_HOME: ${JAVA_HOME:-<system default>}"
  echo "=============================================================================="

  # 1. Start Docker Infrastructure (Postgres, Redis, Kafka, kafka-init, Kafka UI, Keycloak)
  echo ""
  echo "[1/5] Starting Docker Infrastructure (Kafka, Keycloak, Postgres, Redis)..."
  remove_existing_containers

  if is_port_listening "${POSTGRES_PORT:-5432}"; then
    export POSTGRES_PORT=5433
    echo "    Host port 5432 is in use by a local service; mapping Docker Postgres to host port ${POSTGRES_PORT}."
  fi

  docker compose -f "${COMPOSE_FILE}" up -d --remove-orphans --force-recreate
  ensure_postgres_databases

  echo "==> Waiting for Kafka broker (localhost:9092) to become healthy..."
  until docker exec pizza-co-kafka /opt/kafka/bin/kafka-broker-api-versions.sh --bootstrap-server localhost:9092 > /dev/null 2>&1; do
    sleep 2
  done
  echo "    Kafka broker is healthy and topics are provisioned via kafka-init."

  # 2. Provision Keycloak Realm, Roles, Clients, and 12 Users
  echo ""
  echo "[2/5] Provisioning Keycloak Realm ('pizza-co') and Users..."
  if [[ -x "${ROOT_DIR}/infra/keycloak/provision-keycloak-users.sh" ]]; then
    "${ROOT_DIR}/infra/keycloak/provision-keycloak-users.sh"
  fi

  # 3. Start Eureka Server first
  echo ""
  echo "[3/5] Starting Eureka Service Registry (port 8761)..."
  start_spring_service "eureka-server" "eureka-server" "8761"
  wait_for_http "eureka-server" "http://localhost:8761/actuator/health" 90

  # 4. Start Spring Boot Microservices & API Gateway
  echo ""
  echo "[4/5] Starting Spring Boot Microservices & API Gateway..."
  stop_process_by_pid_or_port "api-gateway" "8080"
  stop_process_by_pid_or_port "live_location_service" "8087"
  stop_process_by_pid_or_port "responder_service" "8086"
  stop_process_by_pid_or_port "command_center_service" "8084"
  stop_process_by_pid_or_port "order_incident_adapter_service" "8083"
  stop_process_by_pid_or_port "order_service" "8082"

  start_spring_service "order_service" "order_service" "8082"
  start_spring_service "order_incident_adapter_service" "order_incident_adapter_service" "8083"
  start_spring_service "command_center_service" "command_center_service" "8084" "-Dspring-boot.run.profiles=local"
  start_spring_service "responder_service" "responder_service" "8086"
  start_spring_service "live_location_service" "live_location_service" "8087"
  start_spring_service "api-gateway" "api-gateway" "8080"

  wait_for_http "order_service" "http://localhost:8082/actuator/health" 90
  wait_for_http "order_incident_adapter_service" "http://localhost:8083/actuator/health" 90
  wait_for_http "command_center_service" "http://localhost:8084/actuator/health" 90
  wait_for_http "responder_service" "http://localhost:8086/actuator/health" 90
  wait_for_http "live_location_service" "http://localhost:8087/actuator/health" 90
  wait_for_http "api-gateway" "http://localhost:8080/actuator/health" 90

  # 5. Start Frontend Applications
  echo ""
  echo "[5/5] Starting Frontend Applications..."
  start_vite_app "command_center_web_app" "command_center_web_app" "5173"
  start_vite_app "responder_web_app" "responder_web_app" "5174"
  start_order_app

  sleep 3
  echo ""
  print_status
  echo "Logs directory : ${LOG_DIR}"
  echo "To stop all    : ./start-all.sh stop   (or ./stop-all.sh)"
}

start_services_only() {
  resolve_java_home
  echo "=============================================================================="
  echo " Ensuring Pizza Co. Microservices, API Gateway & Frontends Are Running"
  echo " JAVA_HOME: ${JAVA_HOME:-<system default>}"
  echo "=============================================================================="

  start_spring_service "eureka-server" "eureka-server" "8761"
  wait_for_http "eureka-server" "http://localhost:8761/actuator/health" 90

  start_spring_service "order_service" "order_service" "8082"
  start_spring_service "order_incident_adapter_service" "order_incident_adapter_service" "8083"
  start_spring_service "command_center_service" "command_center_service" "8084" "-Dspring-boot.run.profiles=local"
  start_spring_service "responder_service" "responder_service" "8086"
  start_spring_service "live_location_service" "live_location_service" "8087"

  stop_process_by_pid_or_port "api-gateway" "8080"
  start_spring_service "api-gateway" "api-gateway" "8080"

  wait_for_http "order_service" "http://localhost:8082/actuator/health" 90
  wait_for_http "order_incident_adapter_service" "http://localhost:8083/actuator/health" 90
  wait_for_http "command_center_service" "http://localhost:8084/actuator/health" 90
  wait_for_http "responder_service" "http://localhost:8086/actuator/health" 90
  wait_for_http "live_location_service" "http://localhost:8087/actuator/health" 90
  wait_for_http "api-gateway" "http://localhost:8080/actuator/health" 90

  start_vite_app "command_center_web_app" "command_center_web_app" "5173"
  start_vite_app "responder_web_app" "responder_web_app" "5174"
  start_order_app

  echo ""
  print_status
}

ACTION="${1:-start}"
case "${ACTION}" in
  start)
    start_all
    ;;
  services)
    start_services_only
    ;;
  stop)
    stop_all
    ;;
  restart)
    stop_all
    sleep 2
    start_all
    ;;
  status)
    print_status
    ;;
  *)
    echo "Usage: $0 {start|services|stop|restart|status}"
    exit 1
    ;;
esac
