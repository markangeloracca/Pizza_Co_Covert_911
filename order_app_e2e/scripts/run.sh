#!/usr/bin/env bash
# Run the order_app end-to-end suite on an iOS simulator.
#
#   ./scripts/run.sh                    # every journey
#   ./scripts/run.sh --include-tags smoke
#   ./scripts/run.sh flows/04_checkout_place_order.yaml
#
# Environment (all optional):
#   DEVICE_NAME   simulator to use               (default: "iPhone 17")
#   DEVICE_UDID   exact simulator, overrides DEVICE_NAME
#   APP_ID        bundle id under test           (default: Expo Go, host.exp.Exponent)
#   APP_URL       Metro URL Expo Go should open  (default: exp://127.0.0.1:8085;
#                 set to "" for a dev/release build launched by APP_ID)
#   E2E_USERNAME / E2E_PASSWORD / E2E_SAFE_PIN   test customer (default: customer1)
#   E2E_LAT / E2E_LNG                            simulated device location (Calgary)
#   E2E_REPORT    html+pdf (default) | html | none   which readable reports to build
#
# Reports land in reports/: junit.xml for CI, the readable report at
# reports/html/index.html, the same report as reports/order_app_e2e_report.pdf,
# and Maestro's raw screenshots and logs under reports/artifacts/.

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${HERE}"

DEVICE_NAME="${DEVICE_NAME:-iPhone 17}"
APP_ID="${APP_ID:-host.exp.Exponent}"
APP_URL="${APP_URL-exp://127.0.0.1:8085}"
E2E_USERNAME="${E2E_USERNAME:-customer1}"
E2E_PASSWORD="${E2E_PASSWORD:-PizzaCust1!2026}"   # dev fixture from infra/keycloak
E2E_SAFE_PIN="${E2E_SAFE_PIN:-2486}"               # dev fixture from InMemorySafePinVerifier
E2E_LAT="${E2E_LAT:-51.0447}"
E2E_LNG="${E2E_LNG:--114.0719}"
E2E_REPORT="${E2E_REPORT:-html+pdf}"
GATEWAY_URL="${GATEWAY_URL:-http://localhost:8080}"
KEYCLOAK_URL="${KEYCLOAK_URL:-http://localhost:8081}"

fail() { echo "✗ $*" >&2; exit 1; }
ok()   { echo "✓ $*"; }

# --- Preflight: the journeys are end to end, so the platform must be up. ----
command -v maestro >/dev/null || fail "Maestro is not installed: brew install mobile-dev-inc/tap/maestro"
command -v xcrun   >/dev/null || fail "Xcode command line tools are required."

curl -sf -o /dev/null "${GATEWAY_URL}/api/v1/menu" \
  || fail "API gateway not answering at ${GATEWAY_URL}. Run ./start-all.sh from the repo root."
ok "API gateway and order_service"
curl -sf -o /dev/null "${KEYCLOAK_URL}/realms/pizza-co/.well-known/openid-configuration" \
  || fail "Keycloak realm pizza-co not answering at ${KEYCLOAK_URL}."
ok "Keycloak"

if [[ -n "${APP_URL}" ]]; then
  metro="http://${APP_URL#exp://}"
  curl -sf "${metro}/status" | grep -q "packager-status:running" \
    || fail "Metro not running at ${metro}. Run ./start-all.sh or (cd order_app && npm start)."
  ok "Metro at ${metro}"
fi

# --- Simulator --------------------------------------------------------------
if [[ -z "${DEVICE_UDID:-}" ]]; then
  # Prefer a booted device with this name, then any available one.
  DEVICE_UDID="$(xcrun simctl list devices available \
    | grep -E "^\s+${DEVICE_NAME} \(" | grep "(Booted)" | head -1 | grep -oE '[0-9A-F-]{36}' || true)"
  if [[ -z "${DEVICE_UDID}" ]]; then
    DEVICE_UDID="$(xcrun simctl list devices available \
      | grep -E "^\s+${DEVICE_NAME} \(" | head -1 | grep -oE '[0-9A-F-]{36}' || true)"
  fi
fi
[[ -n "${DEVICE_UDID}" ]] || fail "No simulator named '${DEVICE_NAME}'. Set DEVICE_NAME or DEVICE_UDID."

xcrun simctl boot "${DEVICE_UDID}" 2>/dev/null || true
xcrun simctl bootstatus "${DEVICE_UDID}" -b >/dev/null
ok "Simulator ${DEVICE_NAME} (${DEVICE_UDID}) booted"

xcrun simctl get_app_container "${DEVICE_UDID}" "${APP_ID}" >/dev/null 2>&1 \
  || fail "${APP_ID} is not installed on the simulator. For Expo Go: cd order_app && npx expo start --ios --port 8085 installs it."

# Grant location so checkout's "use my location" needs no permission dialog,
# and pin the device to a fixed point so every run orders to the same place.
xcrun simctl privacy "${DEVICE_UDID}" grant location "${APP_ID}" >/dev/null 2>&1 || true
xcrun simctl location "${DEVICE_UDID}" set "${E2E_LAT},${E2E_LNG}" >/dev/null
ok "Location granted and set to ${E2E_LAT},${E2E_LNG}"

# --- Run --------------------------------------------------------------------
mkdir -p reports
targets=(.)
extra=()
# A flow file or folder becomes the target; everything else (for example
# `--include-tags smoke`) is passed through to `maestro test`.
for arg in "$@"; do
  if [[ -e "${arg}" ]]; then
    targets=("${arg}")
  else
    extra+=("${arg}")
  fi
done

set +e
maestro --device "${DEVICE_UDID}" test \
  --format junit --output reports/junit.xml \
  --test-output-dir reports/artifacts \
  -e APP_ID="${APP_ID}" \
  -e APP_URL="${APP_URL}" \
  -e USERNAME="${E2E_USERNAME}" \
  -e PASSWORD="${E2E_PASSWORD}" \
  -e SAFE_PIN="${E2E_SAFE_PIN}" \
  ${extra[@]+"${extra[@]}"} \
  "${targets[@]}"
status=$?
set -e

# --- Readable reports (never change the test result) --------------------------
echo
case "${E2E_REPORT}" in
  none) ;;
  html) python3 scripts/report.py || echo "warning: could not build the HTML report" >&2 ;;
  *)    python3 scripts/report.py --pdf || echo "warning: could not build the HTML/PDF report (see above)" >&2 ;;
esac

echo "JUnit report: ${HERE}/reports/junit.xml"
echo "Artifacts:    ${HERE}/reports/artifacts"
exit "${status}"
