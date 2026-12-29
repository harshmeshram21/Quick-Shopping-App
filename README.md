# Quick Shopping

Quick Shopping is a React storefront with an Express API. Product browsing uses the DummyJSON catalog through the API, and checkout validates current product prices, stock, and Firebase Auth identity on the server before recording orders in SQLite.

## Requirements

- Node.js 22.13 or newer
- npm
- Internet access for the DummyJSON product catalog and Firebase Auth

## Run the full stack

```bash
npm install
npm run dev:fullstack
```

Open the Vite URL printed in the terminal (usually `http://localhost:5173`). The API runs on port `3001`; Vite proxies `/api` requests to it and falls back automatically to an in-process Express app if you run `npm run dev` alone. Local orders and contact submissions are stored in `server/data/orders.sqlite` (ignored by Git).

You can also serve a production build directly from Express with:

```bash
npm run build
npm start
```

## Firebase login & protected routes

Login uses Firebase Auth (`VITE_FIREBASE_*` in `.env` locally or Vercel project environment variables). Copy `.env.example` to `.env` to configure your Firebase project.

- Protected storefront pages (`/home`, `/products/:id`, `/cart`, `/orders`, `/profile`, `/contact`) require a signed-in user.
- Order routes verify the Firebase ID token (`Authorization: Bearer ...`) using Google's rotating public certificates and isolate orders per `uid`.

## API & Vercel deployment

- `GET /api/health` — API health
- `GET /api/products?limit=194` — product catalog with non-cancelled SQLite order quantities subtracted from stock
- `GET /api/products/:id` — single product detail with remaining stock
- `GET /api/orders` — lists the signed-in user's orders with line items (newest first)
- `POST /api/orders` — validates item IDs, quantities (`1..20`), and remaining stock, calculates total from catalog prices, and stores an order
- `POST /api/orders/:id/cancel` — cancels a placed order and restores available stock
- `POST /api/contact` — validates and stores contact form messages

`api/` exposes the same Express app for Vercel Serverless Functions, and `vercel.json` excludes `/api/*` from the SPA `/index.html` rewrite. On Vercel, SQLite falls back to `/tmp` (ephemeral per serverless instance); swap `server/orderStore.js` for a managed database (e.g., Postgres, Turso, or Firestore) for durable cloud persistence.

## Checks

```bash
npm run lint
npm test
npm run build
```

Checkout is a demo order flow; it does not process payments.
