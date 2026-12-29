import express from "express";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const app = express();
const port = Number(process.env.API_PORT || 3001);
const defaultDatabasePath = fileURLToPath(new URL("./data/orders.sqlite", import.meta.url));
const databasePath = resolve(process.env.ORDERS_DB_PATH || defaultDatabasePath);

mkdirSync(dirname(databasePath), { recursive: true });
const database = new DatabaseSync(databasePath);
database.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    total REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    unit_price REAL NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0)
  );
`);

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

let productCache = { expiresAt: 0, products: [] };

async function getProducts(limit = 194) {
  if (productCache.expiresAt > Date.now() && productCache.products.length) {
    return productCache.products.slice(0, limit);
  }

  const response = await fetch("https://dummyjson.com/products?limit=194");
  if (!response.ok) throw Object.assign(new Error("Product catalog is unavailable"), { statusCode: 502 });

  const payload = await response.json();
  productCache = {
    products: Array.isArray(payload.products) ? payload.products : [],
    expiresAt: Date.now() + 5 * 60 * 1000,
  };
  return productCache.products.slice(0, limit);
}

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.get("/api/products", async (request, response, next) => {
  const requestedLimit = Number.parseInt(request.query.limit ?? "194", 10);
  const limit = Number.isInteger(requestedLimit)
    ? Math.min(Math.max(requestedLimit, 1), 194)
    : 194;

  try {
    const products = await getProducts(limit);
    response.json({ products, total: products.length, skip: 0, limit });
  } catch (error) {
    next(error);
  }
});

app.post("/api/orders", async (request, response, next) => {
  const requestedItems = request.body?.items;
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    return response.status(400).json({ message: "Add at least one item before checkout." });
  }
  if (requestedItems.length > 50) {
    return response.status(400).json({ message: "An order can contain up to 50 different items." });
  }

  const normalizedItems = [];
  const seenIds = new Set();
  for (const item of requestedItems) {
    const id = Number(item?.id);
    const quantity = Number(item?.quantity);
    if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 20) {
      return response.status(400).json({ message: "Each item needs a valid product ID and quantity from 1 to 20." });
    }
    if (seenIds.has(id)) {
      return response.status(400).json({ message: "Each product can appear only once in the order." });
    }
    seenIds.add(id);
    normalizedItems.push({ id, quantity });
  }

  try {
    const products = await getProducts();
    const lines = normalizedItems.map(({ id, quantity }) => {
      const product = products.find((candidate) => candidate.id === id);
      if (!product) throw Object.assign(new Error(`Product ${id} was not found.`), { statusCode: 404 });
      if (quantity > product.stock) throw Object.assign(new Error(`${product.title} does not have enough stock.`), { statusCode: 409 });
      return {
        id: product.id,
        title: product.title,
        unitPrice: Number(product.price),
        quantity,
      };
    });
    const total = Number(lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0).toFixed(2));

    database.exec("BEGIN IMMEDIATE");
    try {
      const result = database.prepare("INSERT INTO orders (total) VALUES (?)").run(total);
      const orderId = Number(result.lastInsertRowid);
      const insertItem = database.prepare(
        "INSERT INTO order_items (order_id, product_id, title, unit_price, quantity) VALUES (?, ?, ?, ?, ?)"
      );
      for (const line of lines) {
        insertItem.run(orderId, line.id, line.title, line.unitPrice, line.quantity);
      }
      database.exec("COMMIT");
      const order = database.prepare("SELECT id, total, created_at AS createdAt FROM orders WHERE id = ?").get(orderId);
      return response.status(201).json(order);
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  } catch (error) {
    next(error);
  }
});

app.use((error, _request, response, _next) => {
  const status = error.statusCode || 500;
  if (status >= 500) console.error("API request failed:", error.message);
  response.status(status).json({
    message: status >= 500 ? "The shopping service is temporarily unavailable." : error.message,
  });
});

const server = app.listen(port, () => {
  console.log(`Quick Shopping API listening on http://localhost:${port}`);
});

function closeServer() {
  server.close(() => {
    database.close();
    process.exit(0);
  });
}

process.on("SIGINT", closeServer);
process.on("SIGTERM", closeServer);
