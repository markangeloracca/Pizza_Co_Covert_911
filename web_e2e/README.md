# Web end-to-end functional tests

Playwright tests for the two operator-facing web apps:
**`command_center_web_app`** (dispatcher dashboard, :5173) and
**`responder_web_app`** (field responder portal, :5174), plus journeys that run
both together with a customer order flowing through the real backend.

Nothing is mocked. Tests drive real browsers against the running platform:
gateway, Keycloak, Kafka, the adapter, the command center and the responder
service. They check what each person sees, and where it matters, what the
command center actually recorded.

## Run it

```bash
./start-all.sh                 # from the repo root
cd web_e2e
npm install                    # first time only
npx playwright install chromium

npm test                       # everything (~5 minutes)
npm run test:smoke             # the @smoke subset
npm run test:cc                # command center only
npm run test:responder         # responder portal only
npm run test:journeys          # cross-app journeys only
npm run test:headed            # watch it in a visible browser
npm run report                 # open the HTML report
```

A preflight check runs first. It confirms the gateway and Keycloak answer, and
opens each app in a browser to make sure it actually renders. That catches a
stale `node_modules` (the app returns 200 but one module fails to build) with a
clear message instead of thirty timeouts.

Reports: `reports/html/` (HTML), `reports/e2e-report.pdf` (letter-size PDF: a summary page linking to each project, spec file and failure; set `E2E_PDF=0` to skip it), `reports/junit.xml` (CI). For any failure,
`reports/artifacts/` keeps the screenshot, video and a Playwright trace
(`npx playwright show-trace <trace.zip>`).

## What is covered

### Command center (`tests/command-center`)
| Spec | Covers |
|------|--------|
| `dashboard` | Loads with Socket.IO live · queue matches the command center's incidents · each status filter shows only matching incidents · search narrows and clears · `/` focuses search, `A` toggles the archive · queue panel collapses and expands · a responder going on duty appears in the fleet drawer live, then goes off duty |
| `operator` | Switching dispatcher through Keycloak (persists across reload) · a wrong password does not switch |
| `archive` | Resolved incidents are listed · sample cases load and open for review |

### Responder portal (`tests/responder`)
| Spec | Covers |
|------|--------|
| `auth` | Sign-in disabled until filled · wrong password refused and cleared · a customer account is refused · sign-in shows the unit and the live feed connects · session survives reload · sign-out ends the session |
| `duty` | Going on duty makes the unit AVAILABLE at its location in the command center · moving updates its location · going off duty, and signing out while on duty, take it OFF_DUTY |
| `archive` | Wrong investigation password stays locked · correct one shows incident and shift reports, and locks again · back to dispatches |

### Journeys (`tests/journeys`)
| Spec | Covers |
|------|--------|
| `order-to-resolution` | **The critical path.** Customer order → adapter decodes it (medical, P3) → dashboard shows it live, dispatched to the nearest unit → responder alerted with the decoded situation → accept, en route, on scene, resolve, with the dashboard state, the unit's state and the customer's neutral order status (`PREPARING_IN_KITCHEN` → `IN_THE_OVEN` → `OUT_FOR_DELIVERY` → `DELIVERED`) checked at every step |
| `decline-and-reassign` | Near unit declines with a reason → command center re-matches to the next nearest at once → dashboard shows the new assignment and the decline |
| `dispatcher-actions` | Nobody on duty → incident waits (Awaiting Unit) → dispatcher escalates it to P1 with a note → a unit coming on duty is matched straight away · dispatcher manually reassigns a dispatch: new unit alerted, old unit told it was reassigned |
| `cancellation` | Safe-PIN cancel closes the incident, frees the unit and stands it down on its device · any other PIN raises a duress escalation (P1, duress flag, top of the queue) while the responder keeps the call |
| `mid-call-transfer` | **GitHub #46.** A responder en route requests a transfer → the incident goes to the next unit → the command center marks the unit UNAVAILABLE with the reason (API and fleet drawer) → its heartbeats do not clear it → the dispatcher cannot assign it → a new nearby incident is not offered to it → "Issue resolved — I'm ready" makes it AVAILABLE again |
| `stale-presence` | **GitHub #42.** A responder's app closes without going off duty → within the presence timeout the command center takes it OFF_DUTY (API and fleet drawer) → a unit still sending heartbeats is untouched → an order where the silent unit was goes to the live unit · a unit that goes silent holding a call has the call withdrawn from its inbox. Each test takes about two minutes because it waits out the timeout (`E2E_PRESENCE_TIMEOUT_SECONDS`, default 90, must match the service's `RESPONDER_PRESENCE_TIMEOUT`) |

## Dashboard and device stay in step

A unit's state on the dashboard must match its own app. The suite checks this
wherever the command center takes a call away from a unit:

- **Reassignment** (`dispatcher-actions`): the old unit is AVAILABLE again on
  the dashboard, and its app shows the call as reassigned.
- **Safe-PIN cancel** (`cancellation`): the command center publishes
  `dispatches.withdrawn`, so the portal shows "stood you down", drops the call,
  and the dispatch is `WITHDRAWN`.
- **Silent unit holding a call** (`stale-presence`): after the presence
  timeout the unit is OFF_DUTY and the call is `WITHDRAWN` in its own inbox.

## How the tests stay independent

The platform is one shared, stateful system, so tests run one at a time
(`workers: 1`) and each leaves things as it found them.

- **Their own accounts.** Responders `responder3`/`responder4` and customers
  `customer2`–`customer5`. `customer1` belongs to the order_app Maestro suite,
  and `responder1`/`responder2` are left for people testing by hand. Each
  journey uses its own customer, so an open incident can never absorb another
  test's order as a "situation update".
- **Cleanup through the front door.** After every test, any incident a test
  customer still has open is cancelled with that customer's genuine safe PIN
  (which closes it), any dispatch a test responder still holds is walked to
  RESOLVED, and the responders go off duty.
- **Deterministic matching.** The command center dispatches the nearest
  available unit. Journeys put their responder exactly on the order's
  location. If someone else is on duty there (or anywhere, for the tests that
  need an empty fleet), the test is **skipped** with the reason rather than
  failing on someone else's account.
- **Low-priority orders.** Test orders decode to the lowest priority: medical,
  P3, suspect fled.

## Configuration

Defaults match `start-all.sh` and the dev fixtures in
`infra/keycloak/provision-keycloak-users.sh`. Override with environment
variables: `CC_URL`, `RESPONDER_URL`, `GATEWAY_URL`, `KEYCLOAK_URL`,
`E2E_ARCHIVE_PASSWORD`, and the `E2E_*_USER` / `E2E_*_PASSWORD` names in
`support/env.ts`.

## Layout

```
web_e2e/
├── playwright.config.ts    # three projects: command-center, responder, journeys
├── support/
│   ├── env.ts              # URLs, test accounts, fixed places in Calgary
│   ├── backend.ts          # gateway client: place/cancel orders, read state, clean up
│   ├── fixtures.ts         # backend, cc, portal, openCc(), openPortal()
│   └── global-setup.ts     # preflight: platform up and both apps render
├── pages/
│   ├── CommandCenter.ts    # page object for the dashboard
│   └── ResponderPortal.ts  # page object for the responder portal
└── tests/
    ├── command-center/
    ├── responder/
    └── journeys/
```

## Selectors

Prefer roles and labels (`getByRole`, `getByLabel`). Both apps mostly expose
them well. Where a list item has no accessible identity, the apps carry a
`data-testid` with the record's id and state as data attributes, which tests
assert on directly:

| Hook | App |
|------|-----|
| `incident-row` (`data-incident-id`, `data-state`) | command center queue |
| `dispatch-unit` (`data-responder-id`) | command center incident dialog |
| `fleet-unit` (`data-responder-id`, `data-state`) | command center fleet drawer |
| `archive-row` (`data-incident-id`) | command center archive |
| `cc-connection` (`data-socket`), `cc-operator-pill` | command center header |
| `dispatch-card` (`data-incident-id`, `data-status`) | responder portal |
