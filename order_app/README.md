# Pizza Co. Order App (`order_app`)

Mobile ordering application built with React Native (Expo) and TypeScript. Connects to `auth_service` (`:8081`) for authentication and `order_service` (`:8082`) for browsing the menu, placing orders, and tracking delivery status.

## Tech Stack

- **Framework:** React Native 0.88 + React 19
- **Platform:** Expo SDK 58
- **Language:** TypeScript

## Getting Started

```bash
cd order_app
cp .env.example .env
npm install
npx expo start
```

## Project Structure

```text
order_app/
├── assets/             # App icon, splash screen, and static bundle assets
├── src/
│   ├── assets/         # In-app images and icons
│   ├── components/     # Reusable React Native UI components
│   ├── hooks/          # Custom hooks (auth, cart, location, order polling)
│   ├── screens/        # App screens (Menu, Cart, Checkout, Order Status)
│   ├── services/       # REST API clients for auth_service and order_service
│   └── types/          # Shared TypeScript definitions
├── App.tsx             # Root application component
├── app.json            # Expo configuration
├── index.ts            # Root component registration entry point
├── package.json        # Scripts & dependencies
└── tsconfig.json       # TypeScript configuration
```
