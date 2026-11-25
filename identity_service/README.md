# Identity Service (`identity_service`)

Customer account identity verification for Pizza Co. Opens a Stripe Identity verification session for the signed-in customer, hands the mobile app the session id and a single-use ephemeral key so the native SDK can run the document + selfie capture, settles the result from Stripe's signed webhook, and publishes the outcome to `identity.verification-completed`. Runs on port `8088`; the two customer paths are reached through `api-gateway` with a Keycloak customer token, and the webhook is reached directly and authenticated by signature.

## Tech Stack

- **Java:** 17
- **Spring Boot:** 3.4.3
- **Dependencies:** Spring Web, Spring JDBC, PostgreSQL, Flyway, Spring for Apache Kafka, Spring Boot Actuator, springdoc-openapi, stripe-java 34.1.0

## API

| Method | Path | Through the gateway | Notes |
| --- | --- | --- | --- |
| `POST` | `/api/v1/identity/session` | yes | Starts or resumes a check. Returns `{ id, ephemeralKeySecret }`. |
| `GET` | `/api/v1/identity/status` | yes | Current status plus ordinary customer wording. |
| `POST` | `/api/v1/identity/webhook` | **no** | Stripe only, authenticated by `Stripe-Signature`. |

The customer is never named in a request body: the gateway derives `X-User-Id` and `X-User-Email` from the verified JWT (`JwtIdentityHeaderFilter`) and strips any client-supplied copies. The webhook is deliberately absent from the gateway's route predicate, so it cannot be reached through it.

## Configuration

Secrets live in the environment only — never in `application.yml`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | *(empty)* | Live provider. Empty → in-memory stand-in, so the stack still demos. |
| `STRIPE_WEBHOOK_SECRET` | *(empty)* | Webhook signing secret. Empty → every webhook is refused. |
| `STRIPE_API_VERSION` | `2026-10-28.endive` | Pinned by stripe-java 34.1.0; the Identity React Native SDK requires the ephemeral key to be minted against this exact version. |
| `STRIPE_REQUIRE_MATCHING_SELFIE` | `true` | Canada is a supported document-check country. The ID-number check is US-only and is never requested. |
| `IDENTITY_SESSION_KEY` | *(empty)* | Base64 32-byte AES key; session ids are AES-GCM encrypted at rest. Generated on first run by `start-all.sh`. Empty → the service starts healthy and then throws on the first check. |
| `IDENTITY_DB_URL` / `_USER` / `_PASSWORD` | local `identity_db` | Flyway migrates `db/migration` on boot. |

Nothing Stripe returns about the person is stored — no name, date of birth, address, or document image. The row holds the customer id, the encrypted session id with a SHA-256 blind index for webhook lookup, the status, and the last error code.

## Setting up a new machine

Secrets are read from `~/.pizzaco/stripe.env`, outside the repo so they cannot be
committed. `stripe.env.example` in the repo root documents every variable.

```bash
mkdir -p ~/.pizzaco
cp stripe.env.example ~/.pizzaco/stripe.env
chmod 600 ~/.pizzaco/stripe.env
```

`IDENTITY_SESSION_KEY` needs no attention — `start-all.sh` generates one on first
run. It encrypts session ids in your own local database, so it is personal to
your machine: never share it, and once it has stored rows, do not change it.

`STRIPE_SECRET_KEY` is the one manual step, and the stack behaves very
differently without it:

| | With a key | Without |
| --- | --- | --- |
| Provider | Stripe Identity | in-memory stand-in |
| Result of a check | whatever Stripe decides | **always passes** |

The fallback exists so the stack demos end to end for anyone without a Stripe
account. It verifies nothing. Which mode is live is announced by `start-all.sh`
on startup and shown in `./start-all.sh status`, so it is never a surprise.

Get a sandbox key from Stripe Dashboard → Developers → API keys, in sandbox
mode. Use your own; do not pass one around the team.

### Running the mobile app against this

`order_app` uses `@stripe/stripe-identity-react-native`, a custom native module.
**Expo Go cannot load it** — the app will run, the screen will render, and the
check will fail with a generic "please try again" that looks like a backend
fault. You need a dev build:

```bash
cd order_app
npx expo run:ios      # or: npx expo run:android
```

`ios/` and `android/` are generated and gitignored, so a fresh clone has neither
until you run that. Android has not been exercised yet.

## Getting Started

```bash
cd identity_service
./mvnw spring-boot:run
```

Swagger UI: `http://localhost:8088/swagger-ui.html`

Forward webhooks while developing:

```bash
stripe listen --forward-to localhost:8088/api/v1/identity/webhook
```

Run tests (the repo targets Java 17; a newer JDK breaks Mockito's inline mock maker):

```bash
cd identity_service
JAVA_HOME="$(/usr/libexec/java_home -v 17)" ./mvnw test
```
