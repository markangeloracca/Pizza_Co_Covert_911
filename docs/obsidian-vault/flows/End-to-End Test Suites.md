---
type: flow
ecosystem: "[[Pizza Ecosystem]]"
---

# End-to-End Test Suites

Two suites drive the real apps against the running platform (`./start-all.sh`). Nothing is mocked: every order goes through [[Spring API Gateway]], [[Keycloak IAM]], Kafka and every service. This is how [[End-to-End Order Flow]] and [[Incident Lifecycle]] are checked from the outside.

| Suite | Folder | Tool | Drives |
|-------|--------|------|--------|
| Order app UI | `order_app_e2e/` | Maestro, iOS simulator (Expo Go) | [[Order App]] |
| Web apps | `web_e2e/` | Playwright, Chromium | [[Command Center Web App]], [[Responder Web App]], and both together |

```mermaid
flowchart LR
    M[order_app_e2e<br/>Maestro] -->|taps the UI| OA[Order App]
    P[web_e2e<br/>Playwright] -->|drives| CW[Command Center Web App]
    P -->|drives| RW[Responder Web App]
    P -->|places and cancels orders<br/>reads state| GW[API Gateway]
    OA --> GW
    CW --> GW
    RW --> GW
    GW --> SVC[Order, Adapter, Command Center,<br/>Responder, Live Location services]
```

## order_app_e2e (Maestro)

Seven customer journeys: onboarding and sign-in, menu and search, customizing and the cart, **checkout and placing an order** (the critical path), order history with modify and cancel, session persistence, and sign-out. Every screen a bystander could see is checked for emergency wording (the covertness rule).

- Run: `cd order_app_e2e && ./scripts/run.sh` (or `--include-tags smoke`).
- Selectors are `testID`s that use plain menu codes only (`option-VEGGIES`), so no covert meaning reaches the accessibility tree.
- Every order a test places is cancelled with the test customer's genuine safe PIN, which closes the incident it raised.
- Each run also builds a readable report: `reports/html/index.html` (self-contained, with checkpoint screenshots and step logs) and `reports/order_app_e2e_report.pdf`, from `scripts/report.py`. Test credentials are masked.

## web_e2e (Playwright)

Three projects:

- **command-center**: the dashboard on its own. Live Socket.IO connection, queue filters and search, keyboard shortcuts, the fleet drawer, switching operator, the archive.
- **responder**: the portal on its own. Sign-in errors, role check, duty on and off (checked against the command center), session, the investigation archive.
- **journeys**: both apps plus a customer order, end to end:
  - `order-to-resolution`: order → decoded → dispatched to the nearest unit → accept, en route, on scene, resolve, with the dashboard, the unit and the customer's neutral order status checked at every step.
  - `decline-and-reassign`: a decline goes straight to the next nearest unit.
  - `dispatcher-actions`: an incident waits for a unit, is re-triaged, and is dispatched when a unit comes on duty; manual reassignment.
  - `cancellation`: the safe PIN closes; any other PIN escalates to duress.
  - `mid-call-transfer` (GitHub #46): a transfer request makes the unit `UNAVAILABLE` with its reason, heartbeats do not clear it, it is neither matched nor assignable, and it recovers when the responder reports ready.
  - `stale-presence` (GitHub #42): a responder whose app closes without signing off is taken off duty after the presence timeout and never dispatched; if it was holding a call, the call is withdrawn from its own inbox too.

Run: `cd web_e2e && npm test` (about 5 minutes), `npm run test:smoke`, `npm run report`.

### Dashboard and device stay in step

Several journeys check that a unit's state on the dashboard matches its own app: a reassigned unit is `AVAILABLE` again, a safe-PIN cancel stands the unit down on its device (`cancellation`, via [[topic-dispatches-withdrawn]]), and a unit that goes silent holding a call has it withdrawn (`stale-presence`).

## Keeping tests independent

The platform is one shared, stateful system, so tests run one at a time and each one cleans up after itself through the normal APIs. Open incidents are cancelled with the customer's genuine safe PIN, responders still holding a dispatch walk it to resolved, and responders go off duty. Each suite uses its own accounts: the Maestro suite uses `customer1`; the web suite uses `customer2` to `customer5` and `responder3` and `responder4`. `responder1` and `responder2` are left for manual testing.
