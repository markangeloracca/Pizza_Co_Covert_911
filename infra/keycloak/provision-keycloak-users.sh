#!/usr/bin/env bash
set -euo pipefail

CONTAINER="${KEYCLOAK_CONTAINER:-pizza-co-keycloak}"
KC_INTERNAL_URL="http://localhost:8080"
KC_ADMIN_USER="${KEYCLOAK_ADMIN:-admin}"
KC_ADMIN_PASS="${KEYCLOAK_ADMIN_PASSWORD:-admin}"
REALM="pizza-co"
KCADM="/opt/keycloak/bin/kcadm.sh"

echo "==> Waiting for Keycloak container '${CONTAINER}' to accept admin credentials..."
until docker exec "${CONTAINER}" "${KCADM}" config credentials \
  --server "${KC_INTERNAL_URL}" \
  --realm master \
  --user "${KC_ADMIN_USER}" \
  --password "${KC_ADMIN_PASS}" > /dev/null 2>&1; do
  sleep 3
done

if docker exec "${CONTAINER}" "${KCADM}" get "realms/${REALM}" > /dev/null 2>&1; then
  echo "==> Realm '${REALM}' already exists."
else
  echo "==> Creating realm '${REALM}'..."
  docker exec "${CONTAINER}" "${KCADM}" create realms \
    -s realm="${REALM}" \
    -s enabled=true \
    -s registrationAllowed=false \
    -s resetPasswordAllowed=true \
    -s loginWithEmailAllowed=true \
    -s accessTokenLifespan=900 \
    -s ssoSessionIdleTimeout=1800 \
    -s ssoSessionMaxLifespan=36000
fi

# Mobile clients ask for the `offline_access` scope so a signed-in customer is
# not sent back to the sign-in screen every 30 minutes. Offline sessions ignore
# the SSO timeouts above and use these instead: a 7-day sliding idle window
# with a 30-day absolute cap (OWASP ASVS 5.0 V10.4.8). Re-applied on every run
# so an existing realm picks it up. Only clients that request `offline_access`
# are affected, so browser sessions keep the timeouts set above.
echo "==> Setting offline session lifetimes (7d idle / 30d max)..."
docker exec "${CONTAINER}" "${KCADM}" update "realms/${REALM}" \
  -s offlineSessionIdleTimeout=604800 \
  -s offlineSessionMaxLifespanEnabled=true \
  -s offlineSessionMaxLifespan=2592000

docker exec "${CONTAINER}" "${KCADM}" update "realms/${REALM}/users/profile" \
  -s 'unmanagedAttributePolicy=ENABLED' > /dev/null 2>&1 || true

create_role() {
  local role_name="$1"
  local role_desc="$2"
  if ! docker exec "${CONTAINER}" "${KCADM}" get "realms/${REALM}/roles/${role_name}" > /dev/null 2>&1; then
    docker exec "${CONTAINER}" "${KCADM}" create "realms/${REALM}/roles" \
      -s name="${role_name}" \
      -s description="${role_desc}"
  fi
}

create_role "ROLE_CUSTOMER" "Order App customer with access to order_service customer APIs"
create_role "ROLE_DISPATCHER" "Command Center operator with access to command_center_service incident & responder APIs"
create_role "ROLE_RESPONDER" "Field responder with access to dispatch accept/reject, status update, and presence APIs"

add_attr_mapper() {
  local client_uuid="$1"
  local mapper_name="$2"
  local user_attr="$3"
  local claim_name="$4"

  docker exec "${CONTAINER}" "${KCADM}" create "clients/${client_uuid}/protocol-mappers/models" -r "${REALM}" \
    -s name="${mapper_name}" \
    -s protocol="openid-connect" \
    -s protocolMapper="oidc-usermodel-attribute-mapper" \
    -s 'config."user.attribute"='"${user_attr}" \
    -s 'config."claim.name"='"${claim_name}" \
    -s 'config."jsonType.label"=String' \
    -s 'config."id.token.claim"=true' \
    -s 'config."access.token.claim"=true' \
    -s 'config."userinfo.token.claim"=true' > /dev/null 2>&1 || true
}

create_public_client() {
  local client_id="$1"
  local client_name="$2"
  local existing_id
  existing_id=$(docker exec "${CONTAINER}" "${KCADM}" get clients -r "${REALM}" -q "clientId=${client_id}" --fields id --format csv --noquotes | tr -d '\r')

  if [[ -z "${existing_id}" ]]; then
    existing_id=$(docker exec "${CONTAINER}" "${KCADM}" create clients -r "${REALM}" -i \
      -s clientId="${client_id}" \
      -s name="${client_name}" \
      -s enabled=true \
      -s publicClient=true \
      -s standardFlowEnabled=true \
      -s directAccessGrantsEnabled=true \
      -s 'redirectUris=["http://localhost:*","http://127.0.0.1:*","exp://localhost:*","pizzaco://*"]' \
      -s 'webOrigins=["*"]' | tr -d '\r')
  fi

  add_attr_mapper "${existing_id}" "customer-phone-mapper" "customer_phone" "customer_phone"
  add_attr_mapper "${existing_id}" "default-address-mapper" "delivery_default_address" "delivery_default_address"
  add_attr_mapper "${existing_id}" "alt-contact-name-mapper" "alt_contact_name" "alt_contact_name"
  add_attr_mapper "${existing_id}" "alt-contact-phone-mapper" "alt_contact_phone" "alt_contact_phone"
  add_attr_mapper "${existing_id}" "alt-contact-rel-mapper" "alt_contact_relationship" "alt_contact_relationship"
  add_attr_mapper "${existing_id}" "unit-callsign-mapper" "unit_callsign" "unit_callsign"
  add_attr_mapper "${existing_id}" "responder-spec-mapper" "specialization" "specialization"
}

create_public_client "pizza-order-app" "Pizza Co. Mobile Order App"
create_public_client "command-center-web" "Pizza Co. Command Center Web Dashboard"
create_public_client "responder-app" "Pizza Co. Responder Web/Mobile App"

provision_user() {
  local username="$1"
  local password="$2"
  local first_name="$3"
  local last_name="$4"
  local email="$5"
  local role_name="$6"
  shift 6

  local user_id
  user_id=$(docker exec "${CONTAINER}" "${KCADM}" get users -r "${REALM}" -q "username=${username}" --fields id --format csv --noquotes | tr -d '\r')

  if [[ -z "${user_id}" ]]; then
    docker exec "${CONTAINER}" "${KCADM}" create users -r "${REALM}" \
      -s username="${username}" \
      -s firstName="${first_name}" \
      -s lastName="${last_name}" \
      -s email="${email}" \
      -s emailVerified=true \
      -s enabled=true \
      "$@" > /dev/null
  else
    docker exec "${CONTAINER}" "${KCADM}" update "users/${user_id}" -r "${REALM}" \
      -s firstName="${first_name}" \
      -s lastName="${last_name}" \
      -s email="${email}" \
      -s emailVerified=true \
      -s enabled=true \
      "$@" > /dev/null
  fi

  docker exec "${CONTAINER}" "${KCADM}" set-password -r "${REALM}" \
    --username "${username}" \
    --new-password "${password}" > /dev/null

  docker exec "${CONTAINER}" "${KCADM}" add-roles -r "${REALM}" \
    --uusername "${username}" \
    --rolename "${role_name}" > /dev/null 2>&1 || true
}

# 5 order_app users (ROLE_CUSTOMER)
provision_user "customer1" "PizzaCust1!2026" "Alice" "Mercer" "alice.mercer@example.com" "ROLE_CUSTOMER" \
  -s 'attributes.customer_phone=["+14035550101"]' \
  -s 'attributes.delivery_default_address=["101 Maple Ave NW, Calgary, AB"]' \
  -s 'attributes.alt_contact_name=["Evelyn Mercer"]' \
  -s 'attributes.alt_contact_phone=["+14035550191"]' \
  -s 'attributes.alt_contact_relationship=["Sister"]' \
  -s 'attributes.safe_pin=["2486"]' \
  -s 'attributes.duress_pin=["9999"]'

provision_user "customer2" "PizzaCust2!2026" "Brian" "Vance" "brian.vance@example.com" "ROLE_CUSTOMER" \
  -s 'attributes.customer_phone=["+14035550102"]' \
  -s 'attributes.delivery_default_address=["204 Oak St SW, Calgary, AB"]' \
  -s 'attributes.alt_contact_name=["Thomas Vance"]' \
  -s 'attributes.alt_contact_phone=["+14035550192"]' \
  -s 'attributes.alt_contact_relationship=["Brother"]' \
  -s 'attributes.safe_pin=["1357"]' \
  -s 'attributes.duress_pin=["9999"]'

provision_user "customer3" "PizzaCust3!2026" "Clara" "Sterling" "clara.sterling@example.com" "ROLE_CUSTOMER" \
  -s 'attributes.customer_phone=["+14035550103"]' \
  -s 'attributes.delivery_default_address=["312 Pine Cres NE, Calgary, AB"]' \
  -s 'attributes.alt_contact_name=["Hannah Sterling"]' \
  -s 'attributes.alt_contact_phone=["+14035550193"]' \
  -s 'attributes.alt_contact_relationship=["Mother"]' \
  -s 'attributes.safe_pin=["7531"]' \
  -s 'attributes.duress_pin=["9999"]'

provision_user "customer4" "PizzaCust4!2026" "David" "Kovic" "david.kovic@example.com" "ROLE_CUSTOMER" \
  -s 'attributes.customer_phone=["+14035550104"]' \
  -s 'attributes.delivery_default_address=["418 Cedar Blvd SE, Calgary, AB"]' \
  -s 'attributes.alt_contact_name=["Mark Kovic"]' \
  -s 'attributes.alt_contact_phone=["+14035550194"]' \
  -s 'attributes.alt_contact_relationship=["Father"]' \
  -s 'attributes.safe_pin=["8642"]' \
  -s 'attributes.duress_pin=["9999"]'

provision_user "customer5" "PizzaCust5!2026" "Elena" "Rostova" "elena.rostova@example.com" "ROLE_CUSTOMER" \
  -s 'attributes.customer_phone=["+14035550105"]' \
  -s 'attributes.delivery_default_address=["529 Birch Lane NW, Calgary, AB"]' \
  -s 'attributes.alt_contact_name=["Nadia Rostova"]' \
  -s 'attributes.alt_contact_phone=["+14035550195"]' \
  -s 'attributes.alt_contact_relationship=["Partner"]' \
  -s 'attributes.safe_pin=["4321"]' \
  -s 'attributes.duress_pin=["9999"]'

# 2 command_center_web_app users (ROLE_DISPATCHER)
provision_user "dispatcher1" "CmdCenter1!2026" "Sarah" "Jenkins" "sarah.jenkins@pizzaco-ops.local" "ROLE_DISPATCHER" \
  -s 'attributes.console_id=["CONSOLE-ALPHA-01"]' \
  -s 'attributes.shift=["DAY_PRIMARY"]'

provision_user "dispatcher2" "CmdCenter2!2026" "Marcus" "Thorne" "marcus.thorne@pizzaco-ops.local" "ROLE_DISPATCHER" \
  -s 'attributes.console_id=["CONSOLE-BRAVO-02"]' \
  -s 'attributes.shift=["NIGHT_PRIMARY"]'

# 5 responder_web_app users (ROLE_RESPONDER)
provision_user "responder1" "Responder1!2026" "Liam" "Chen" "liam.chen@pizzaco-resp.local" "ROLE_RESPONDER" \
  -s 'attributes.unit_callsign=["UNIT-101"]' \
  -s 'attributes.specialization=["PATROL_FIRST_RESPONDER"]' \
  -s 'attributes.customer_phone=["+14035550201"]'

provision_user "responder2" "Responder2!2026" "Priya" "Patel" "priya.patel@pizzaco-resp.local" "ROLE_RESPONDER" \
  -s 'attributes.unit_callsign=["EMS-202"]' \
  -s 'attributes.specialization=["PARAMEDIC_ALS"]' \
  -s 'attributes.customer_phone=["+14035550202"]'

provision_user "responder3" "Responder3!2026" "Noah" "Brooks" "noah.brooks@pizzaco-resp.local" "ROLE_RESPONDER" \
  -s 'attributes.unit_callsign=["UNIT-103"]' \
  -s 'attributes.specialization=["TACTICAL_RESPONSE"]' \
  -s 'attributes.customer_phone=["+14035550203"]'

provision_user "responder4" "Responder4!2026" "Maya" "Lin" "maya.lin@pizzaco-resp.local" "ROLE_RESPONDER" \
  -s 'attributes.unit_callsign=["UNIT-104"]' \
  -s 'attributes.specialization=["DOMESTIC_INTERVENTION"]' \
  -s 'attributes.customer_phone=["+14035550204"]'

provision_user "responder5" "Responder5!2026" "Carlos" "Diaz" "carlos.diaz@pizzaco-resp.local" "ROLE_RESPONDER" \
  -s 'attributes.unit_callsign=["EMS-205"]' \
  -s 'attributes.specialization=["TRAUMA_EMS"]' \
  -s 'attributes.customer_phone=["+14035550205"]'

echo "==> Keycloak realm '${REALM}' and all 12 users are provisioned."
