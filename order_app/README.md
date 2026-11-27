# Aura Pizza (`order_app`)

The covert ordering mobile app — React Native + Expo (SDK 58, Expo Router,
TypeScript). The **menu is live over REST** (`GET /menu` through the API
gateway); order / identity / auth are still mocked behind interfaces so the
rest of `order_api` is a drop-in swap.

> Covertness: this is an ordinary pizza app. It holds **none** of the covert
> meanings — the pizza→concern mapping lives only in `command_center_service`.
> This app just posts items, add-ons, and extras.

## Run

```bash
cd order_app
npm install
cp .env.example .env   # then edit the API base URL if needed
npm start              # Metro on port 8085; press i (iOS), a (Android), w (web)
```

Use `npm start` (or `./start-all.sh` from the repo root) rather than a bare
`npx expo start`: Expo's default port, 8081, is Keycloak's.

In development, a `localhost` / `127.0.0.1` API or Keycloak URL is rewritten
to the host Metro was reached on (`src/config/env.ts`), so the same `.env`
works on an iOS simulator, a physical phone on the same Wi-Fi, and the Android
emulator. Release builds use the configured URLs unchanged.

End-to-end UI tests for this app live in [`../order_app_e2e`](../order_app_e2e).

Native bottom tabs and Liquid Glass require a dev build or a recent Expo Go.

### Menu data (`.env`)

The menu is fetched from the gateway. Configure where:

```
EXPO_PUBLIC_API_BASE_URL=http://localhost:8080/api/v1   # full path: GET …/api/v1/menu
EXPO_PUBLIC_USE_MOCK=false                              # true = use bundled fixtures, fully offline
```

Before the backend is live, point `EXPO_PUBLIC_API_BASE_URL` at a Bruno/Postman
mock that serves `contracts/menu.sample.json` at `GET /api/v1/menu`. The full
response contract is in `contracts/menu-endpoint.md`.

## Flow

```
Welcome → Sign in → Verify identity (mock Stripe Identity)
        → Menu → Customize → Cart → Checkout → Confirmation
```

## Architecture

| Layer | Location | Notes |
|-------|----------|-------|
| Screens / routing | `src/app` | Expo Router, native Stack + native Tabs |
| Design system | `src/components/ui` | `Button` (compound), `Card`, `SelectableRow`, … |
| Features | `src/features/{menu,cart}` | Screen-specific components |
| State | `src/store` | Zustand: `session`, `cart` (totals derived), `menu` (live fetch) |
| Services (ports) | `src/api` | `MenuService`, `OrderService`, `IdentityService`, `AuthService` |
| HTTP impls | `src/api/http` | `httpClient` (fetch + timeout), `HttpMenuService` (live) |
| Mock impls | `src/api/mock` | Simulated latency + state machines |
| Config | `src/config/env.ts` | Reads `EXPO_PUBLIC_*` env vars |
| Contracts | `contracts/` | Endpoint docs + sample payloads for the backend team |
| Domain types | `src/types` | `order.ts` mirrors the `orders.placed` payload |
| Design tokens | `src/constants/theme.ts` | Light + dark, no hardcoded colors |

### Swapping in the rest of the backend

The menu already runs on `HttpMenuService`. Order / identity / auth are still
mocked — flip each in **one file**, `src/api/index.ts`:

```ts
// before
export const orderService: OrderService = new MockOrderService();
// after
export const orderService: OrderService = new HttpOrderService();
```

Screens depend on the interfaces, not the implementations, so nothing else
changes. The cart already serializes to the `orders.placed` `items[]` shape via
`toOrderItems()`.

## Conventions

Follows the `react-native-skills` ruleset: FlashList for lists, `expo-image`
with blurhash, `Pressable` (never Touchable), native navigators, no `&&` with
falsy values, derived state over stored, `borderCurve: 'continuous'` + CSS
`boxShadow`/`experimental_backgroundImage`. Full light/dark via theme tokens.
