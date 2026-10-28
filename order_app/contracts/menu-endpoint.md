# Menu endpoint contract

The mobile app (`order_app`) loads its menu from a single GET call through the
API gateway. This document is the contract the backend (order_service, behind
the gateway) must satisfy. Until it is live, point the app at a Bruno/Postman
mock that returns `menu.sample.json` from this folder.

## Request

```
GET {EXPO_PUBLIC_API_BASE_URL}/menu
Accept: application/json
```

- Default base URL: `http://localhost:8080/api/v1` → full path `GET http://localhost:8080/api/v1/menu`.
- No auth header today. No query params.
- The app aborts the request after 10s.

## Response

`200 OK`, `Content-Type: application/json`, body:

```jsonc
{
  "items": [ /* MenuItem[] */ ],
  "modifiers": [ /* Modifier[] */ ]
}
```

Both arrays are required to be present; either may be empty. Unknown extra
fields are ignored by the app, so the backend can grow the payload without
breaking the client.

### MenuItem

| Field         | Type       | Required | Notes                                                        |
|---------------|------------|----------|--------------------------------------------------------------|
| `id`          | string     | yes      | Stable id. Sent back verbatim in `POST /orders` as `menuItemId`. |
| `name`        | string     | yes      | Display name.                                                |
| `description` | string     | no       | Defaults to `""` if omitted.                                 |
| `priceCents`  | integer    | yes      | Price in cents (e.g. `1699` = $16.99). No floats.            |
| `imageUrl`    | string     | yes      | Absolute `https://` URL. Loaded directly by the app.         |
| `rating`      | number     | no       | 0–5. Defaults to `0` if omitted.                             |
| `tags`        | string[]   | no       | Defaults to `[]`. Used for search + badges.                  |

### Modifier

| Field        | Type    | Required | Notes                                                       |
|--------------|---------|----------|-------------------------------------------------------------|
| `id`         | string  | yes      | Sent back in `POST /orders` under `addOns[]` / `extras[]`.  |
| `name`       | string  | yes      | Display name.                                               |
| `priceCents` | integer | yes      | Added to the item price when selected.                      |
| `kind`       | string  | yes      | `"addOn"` or `"extra"` exactly. Drives which section it shows in. |
| `icon`       | string  | yes      | An **SF Symbol** name (see below).                          |

#### `icon` values

The app renders `icon` through an iOS SF Symbol. Use one of the names already
in `menu.sample.json` (`leaf.fill`, `circle.hexagongrid.fill`,
`circle.circle.fill`, `flame.fill`, `drop.fill`, `fork.knife`,
`square.stack.3d.up.fill`) or any other valid SF Symbol name. An unrecognized
name renders a neutral dot fallback — it never crashes.

## Covertness note (important)

This payload is a **plain pizza menu with no hidden meaning**. The pizza →
concern mapping lives only in `command_center_service`. Do **not** add any
field to this response that encodes emergency meaning, severity, responders,
or dispatch. Item/modifier ids are opaque labels to the app.

## Errors

Any non-2xx (or a timeout) is shown to the user as an ordinary "couldn't load
the menu" message with a pull-to-retry. No error body shape is required; the
app does not parse error bodies.

## Pointing the app at a mock

In `order_app/.env` (copy from `.env.example`):

```
EXPO_PUBLIC_API_BASE_URL=http://<your-mock-host>/api/v1
EXPO_PUBLIC_USE_MOCK=false
```

Serve `menu.sample.json` at `GET /api/v1/menu`. To work fully offline with the
bundled fixtures instead, set `EXPO_PUBLIC_USE_MOCK=true`.
