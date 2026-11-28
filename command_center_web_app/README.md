# Command Center Web App (`command_center_web_app`)

Web dashboard for operators to view live coverage maps, triage decoded incidents, monitor responder presence, and track active dispatches. Connects to `command_center_service` (`:8084`) and `auth_service` (`:8081`).

## Tech Stack

- **Framework:** React 19 + TypeScript
- **Build Tool:** Vite 6
- **Styling:** Tailwind CSS v4
- **Real-Time Communication:** Socket.IO (`socket.io-client`)

## Getting Started

```bash
cd command_center_web_app
cp .env.example .env
npm install
npm run dev
```

The development server starts on `http://localhost:5173`.

## Configuration

Set these in `.env` (see `.env.example`). They are read at build time, so restart `npm run dev` or rebuild after changing them.

| Variable | Default | Purpose |
|----------|---------|---------|
| `VITE_API_GATEWAY_TARGET` | `http://localhost:8080` | Where the dev server proxies API calls |
| `VITE_ENABLE_SIMULATE_ORDER` | `false` | `true` shows the **Simulate Incoming Covert Distress Order** button in the left rail. It creates a real test incident and may put a demo unit on duty, so leave it off outside local testing and demos. |

## Project Structure

```text
command_center_web_app/
├── public/             # Static assets served at root
├── src/
│   ├── assets/         # Bundled static assets (icons, map markers)
│   ├── components/     # Reusable UI components
│   ├── hooks/          # Custom React hooks
│   ├── pages/          # Application views / screens
│   ├── services/       # REST API & Socket.IO clients (command_center_service, Keycloak IAM)
│   ├── types/          # Shared TypeScript definitions
│   ├── App.tsx         # Root application component
│   ├── index.css       # Global styles & Tailwind entry
│   └── main.tsx        # React DOM entry point
├── .env.example        # Environment variable template
├── index.html          # HTML template
├── package.json        # Scripts & dependencies
├── tsconfig.json       # TypeScript configuration
└── vite.config.ts      # Vite bundler configuration
```
