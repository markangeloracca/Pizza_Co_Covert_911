# Responder Web App

Web client for emergency responders to manage duty presence, receive incident dispatches, and report dispatch status updates (`ACCEPTED`, `DECLINED`, `EN_ROUTE`, `ON_SCENE`, `RESOLVED`).

## Tech Stack

- **Framework:** React 19 + TypeScript
- **Build Tool:** Vite 6
- **Styling:** Tailwind CSS v4
- **Real-Time Communication:** Socket.IO (`socket.io-client`)

## Getting Started

```bash
cd responder_web_app
cp .env.example .env
npm install
npm run dev
```

The development server starts on `http://localhost:5174`.

## Project Structure

```text
responder_web_app/
├── public/             # Static assets served at root
├── src/
│   ├── assets/         # Bundled static assets (icons, images)
│   ├── components/     # Reusable UI components
│   ├── hooks/          # Custom React hooks
│   ├── pages/          # Application views / screens
│   ├── services/       # REST API & Socket.IO clients (Keycloak IAM, order_service)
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
