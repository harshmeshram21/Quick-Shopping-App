# Quick Shopping

Quick Shopping is a React storefront with a local Express API. Product browsing uses the DummyJSON catalog through the API, and checkout validates current product prices on the server before recording orders in SQLite.

## Requirements

- Node.js 22.13 or newer
- npm
- Internet access for the DummyJSON product catalog

## Run the full stack

```bash
npm install
npm run dev:fullstack
```

Open the Vite URL printed in the terminal (usually `http://localhost:5173`). The API runs on port `3001`; Vite proxies `/api` requests to it. Orders are stored in `server/data/orders.sqlite` and that local database file is ignored by Git.

You can also start the services separately with `npm run api` and `npm run dev` in two terminals.

## Firebase login

Login still uses Firebase Auth. Add a local `.env` with the `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, and `VITE_FIREBASE_APP_ID` values from your Firebase project. The shopping catalog and checkout API do not need Firebase credentials.

## API

- `GET /api/health` — API health
- `GET /api/products?limit=194` — product catalog
- `POST /api/orders` — validates item IDs and quantities, calculates the total from catalog prices, and stores an order

Checkout is a demo order flow; it does not process payments.
