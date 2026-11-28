# order_app end-to-end functional tests

Automated UI tests that drive the real `order_app` on an iOS simulator, through
the API gateway, Keycloak, Kafka and every backend service. Nothing is mocked:
each journey is what a customer does, checked against what they see.

Built with [Maestro](https://maestro.dev), the end-to-end tool Expo recommends
for React Native. It drives Expo Go or a native build, and runs in CI and on
EAS Workflows.

## Journeys

| Flow | What it covers | Tags |
|------|----------------|------|
| `01_onboarding_sign_in` | Welcome → sign-in disabled until filled → wrong password shows an ordinary error → sign in → verify identity → menu | smoke, auth |
| `02_menu_browse_search` | Live menu from `GET /menu` lists every pizza; search narrows, empty state, clear | smoke, menu |
| `03_customize_and_cart` | Empty cart → customize size/crust → line summary and price → quantity ± → remove | cart |
| `04_checkout_place_order` | **Critical path.** Customize → cart → checkout with device location → place order → confirmation with neutral progress → cart emptied → cleanup cancel | smoke, checkout |
| `05_order_history_modify_cancel` | Order history → order detail → add-on + kitchen note (`/modify`) → cancel (`/cancel`) | orders |
| `06_session_persistence` | Close and reopen the app: still signed in | auth |
| `07_sign_out` | Sign out, and still signed out after a relaunch | auth |

Every screen a bystander could see after ordering is also checked for the
**covertness rule**: no text mentioning emergencies, incidents, responders,
dispatch, police and so on (`subflows/assert_covert.yaml`).

## Run it

Prerequisites: Xcode with an iOS simulator, Expo Go installed on it, and
Maestro (`brew install mobile-dev-inc/tap/maestro`).

```bash
./start-all.sh                       # from the repo root: infra, services, Metro on :8085
cd order_app_e2e
./scripts/run.sh                     # all journeys (about 6 minutes)
./scripts/run.sh --include-tags smoke
./scripts/run.sh flows/04_checkout_place_order.yaml
```

`run.sh` checks that the gateway, Keycloak and Metro are up, boots the
simulator, grants location permission, pins the device to a fixed location in
Calgary, then runs Maestro, then builds the reports described below.

| Variable | Default | |
|----------|---------|---|
| `DEVICE_NAME` / `DEVICE_UDID` | `iPhone 17` | Simulator to use |
| `APP_ID` | `host.exp.Exponent` (Expo Go) | `com.pizzaco.orderapp` for a dev or release build |
| `APP_URL` | `exp://127.0.0.1:8085` | Metro URL for Expo Go. Set `APP_URL=` (empty) for a native build. Use `exp://<your LAN IP>:8085` to exercise the path a physical phone takes. |
| `E2E_USERNAME` / `E2E_PASSWORD` | `customer1` dev fixture | Keycloak test customer |
| `E2E_SAFE_PIN` | `2486` | That customer's genuine safe PIN (dev fixture) |
| `E2E_LAT` / `E2E_LNG` | `51.0447` / `-114.0719` | Simulated device location |
| `E2E_REPORT` | `html+pdf` | Which readable reports to build after the run: `html+pdf`, `html` or `none` |

To run Maestro directly, pass the same values:
`maestro test -e APP_ID=host.exp.Exponent -e APP_URL=exp://127.0.0.1:8085 -e USERNAME=customer1 -e PASSWORD='PizzaCust1!2026' -e SAFE_PIN=2486 .`

## Reports

Every `run.sh` run produces:

| File | For |
|------|-----|
| `reports/html/index.html` | **The readable report.** Open it in a browser. A single self-contained file (screenshots are embedded), so it can be emailed or attached as is. |
| `reports/order_app_e2e_report.pdf` | The same report as an A4 PDF: a summary page, then one page section per journey, with step logs expanded. |
| `reports/junit.xml` | Machine-readable results for CI. |
| `reports/artifacts/<run>/` | Maestro's raw output per journey: step metadata, logs, checkpoint screenshots, and screenshots and view hierarchies of any failure. |

The report shows:

- **Summary:** the overall verdict, journeys passed and failed with a pass-rate bar, total duration, the simulator, the app and Metro URL, and the test account.
- **Journeys table:** every journey with its tags, status and duration, linked to its section.
- **One section per journey:** what it checks (taken from the comment at the top of the flow file), the **checkpoint screenshots** taken along the way, the failure message and a screenshot at the moment of failure if it failed, and a **step log** with each step's status and time. The log is collapsed in the browser (opened automatically for a failed journey) and always expanded in the PDF.

The test password and safe PIN are never shown: typed values that match them appear as `••••`.

### Building the report on its own

The report is built from files already on disk, so it can be rebuilt or regenerated for an older run without running the tests again:

```bash
python3 scripts/report.py                 # HTML for the latest run
python3 scripts/report.py --pdf           # HTML + PDF
python3 scripts/report.py --pdf reports/release-1.4.pdf                       # PDF at a path of your choice
python3 scripts/report.py --run-dir reports/artifacts/2026-11-26_165734 --pdf # a specific earlier run
python3 scripts/report.py --step-depth 2  # include steps two subflows deep in the log
```

`--run-dir` must be the artifacts folder of the same run as `--junit` (default `reports/junit.xml`, which each run overwrites). Run folders are named by start time.

Requirements: Python 3.9+ (standard library only). PDF output needs Google Chrome, Chromium or Edge. The script finds them in `/Applications`, on the `PATH`, or Playwright's bundled Chromium from `web_e2e`; set `CHROME_PATH` to use another. On macOS, screenshots are downscaled to JPEG with the built-in `sips` before embedding, which keeps the HTML around 2 MB; elsewhere they are embedded at full size.

### Checkpoint screenshots

Each journey takes named screenshots at the moments worth seeing, for example the order confirmation, with `takeScreenshot: checkpoint-<what-it-shows>`. The report shows them in the order they were taken, captioned from the name (`checkpoint-order-confirmed` becomes "Order confirmed"). Add one to a flow and it appears in the next report. Only `checkpoint-*` screenshots are picked up.

## Things to know

- **Test orders are real reports.** Every order placed here goes through Kafka
  and raises an incident in the command center, which gets matched to a
  responder. Test orders use the lowest-priority combination (Cheese Classic,
  Personal, Thin), and every journey that places one cancels it at the end with
  the customer's genuine safe PIN, which closes the incident. A run leaves no
  open incidents. A wrong PIN would *escalate* the incident to critical, so do
  not change `E2E_SAFE_PIN` to an arbitrary value.
- **Selectors are `testID`s**, not on-screen text, so copy changes do not break
  the suite. They use plain menu codes (`option-VEGGIES`,
  `menu-item-CHEESE_CLASSIC`) that are already public in `GET /menu`, so no
  covert meaning reaches the accessibility tree. Add a `testID` to anything new
  you want to test.
- **iOS "Save Password?" sheet.** On iOS 26 and later it is drawn outside the
  app, so Maestro cannot see its buttons. `subflows/dismiss_save_password.yaml`
  detects it indirectly and taps "Not Now" by position.
- **First-run walkthrough.** The order app shows tips on the menu and the
  customize screen until a customer finishes or dismisses them.
  `subflows/dismiss_tour.yaml` gets past them (called from `ensure_signed_in`,
  `add_pizza` and `01`). It uses Continue / "Skip this tip" and the swipe the
  menu's one unskippable tip asks for, not the ✕: that sits under Expo Go's
  floating Tools button, and a tap there opens the developer menu. For the same
  reason `launch.yaml` only taps "Continue" when it is not the tour's button.
- **Options are scrolled to the centre before tapping.** A row at the bottom
  edge can sit behind the "Add to Cart" bar, and a tap there adds the pizza
  instead.
- **Prices in `03_customize_and_cart`** come from the seeded menu
  (`documentation/implementation_plans/pizza_co_menu.md`). Update the assertions
  if the menu prices change.
- **Metro must serve the current code.** `start-all.sh` runs Metro with
  `CI=1`, which does not watch files. After pulling or editing app code, restart
  it (`./start-all.sh stop && ./start-all.sh`) before running the suite.

## Layout

```
order_app_e2e/
├── config.yaml          # Maestro workspace: which flows, in what order
├── flows/               # One file per user journey (these are the tests)
├── subflows/            # Reusable steps: launch, sign in, add pizza, checkout, cancel…
└── scripts/
    ├── run.sh           # Preflight + simulator setup + run + reports
    └── report.py        # Builds the HTML and PDF reports from a run
```

## Extending it

- **CI:** run `scripts/run.sh` on a macOS runner after `start-all.sh`, and
  publish `reports/junit.xml`, and keep `reports/html/index.html` and the PDF as build artifacts. With EAS, a dev build plus a Maestro job in
  `.eas/workflows/` runs the same flows in Expo's cloud.
- **Android:** the flows are written to be platform-neutral, but `run.sh`
  only prepares iOS simulators and they have only been run on iOS. On an
  emulator, call `maestro test` directly with `APP_URL=exp://10.0.2.2:8085`.
- **Command center view:** extend `04` with a Playwright test against
  `command_center_web_app` that asserts the incident appears and closes. That
  checks the covert decoding from the dispatcher's side as well.
