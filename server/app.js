import express from "express";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createFirebaseTokenVerifier } from "./firebaseAuth.js";
import { createOrderStore } from "./orderStore.js";

const DEFAULT_CATALOG_LIMIT = 194;
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
const CATALOG_TIMEOUT_MS = 10_000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function applyRemainingStock(product, orderedQuantity) {
  const baseStock = Math.max(0, Number(product.stock) || 0);
  const remainingStock = Math.max(0, baseStock - orderedQuantity);
  let availabilityStatus = product.availabilityStatus;

  if (remainingStock === 0) {
    availabilityStatus = "Out of Stock";
  } else if (remainingStock <= 5) {
    availabilityStatus = "Low Stock";
  }

  return {
    ...product,
    stock: remainingStock,
    availabilityStatus,
  };
}

function validateOrderItems(requestedItems) {
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    throw Object.assign(new Error("Add at least one item before checkout."), {
      statusCode: 400,
    });
  }
  if (requestedItems.length > 50) {
    throw Object.assign(
      new Error("An order can contain up to 50 different items."),
      { statusCode: 400 }
    );
  }

  const normalizedItems = [];
  const seenIds = new Set();
  for (const item of requestedItems) {
    const id = item?.id;
    const quantity = item?.quantity;
    if (
      typeof id !== "number" ||
      !Number.isSafeInteger(id) ||
      id < 1 ||
      typeof quantity !== "number" ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > 20
    ) {
      throw Object.assign(
        new Error(
          "Each item needs a valid product ID and quantity from 1 to 20."
        ),
        { statusCode: 400 }
      );
    }
    if (seenIds.has(id)) {
      throw Object.assign(
        new Error("Each product can appear only once in the order."),
        { statusCode: 400 }
      );
    }
    seenIds.add(id);
    normalizedItems.push({ id, quantity });
  }

  return normalizedItems;
}

function validateContactPayload(body) {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
  const message = typeof body?.message === "string" ? body.message.trim() : "";

  if (!name || name.length > 100) {
    throw Object.assign(new Error("Please enter your name (1-100 chars)."), {
      statusCode: 400,
    });
  }
  if (!email || email.length > 160 || !EMAIL_REGEX.test(email)) {
    throw Object.assign(new Error("Please enter a valid email address."), {
      statusCode: 400,
    });
  }
  if (subject.length > 160) {
    throw Object.assign(
      new Error("Subject must be 160 characters or fewer."),
      { statusCode: 400 }
    );
  }
  if (!message || message.length > 2000) {
    throw Object.assign(
      new Error("Please enter a message (1-2000 chars)."),
      { statusCode: 400 }
    );
  }

  return { name, email, subject, message };
}

function parsePositiveId(rawValue, label = "ID") {
  const parsed = Number.parseInt(String(rawValue ?? ""), 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || String(parsed) !== String(rawValue)) {
    throw Object.assign(new Error(`Invalid ${label}.`), { statusCode: 400 });
  }
  return parsed;
}

/**
 * Build the Express application with injectable store, fetch, and auth verifier.
 */
export function createApp(options = {}) {
  const {
    databasePath,
    fetchImpl = globalThis.fetch,
    cacheTtlMs = DEFAULT_CACHE_TTL_MS,
    serveStaticDir = null,
    firebaseProjectId = "",
    verifyIdToken = firebaseProjectId
      ? createFirebaseTokenVerifier({ projectId: firebaseProjectId, fetchImpl })
      : null,
  } = options;

  const orderStore = createOrderStore(databasePath);
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));

  let productCache = { expiresAt: 0, products: [] };
  let pendingCatalogFetch = null;

  async function loadCatalog() {
    if (productCache.expiresAt > Date.now() && productCache.products.length) {
      return productCache.products;
    }

    if (!pendingCatalogFetch) {
      pendingCatalogFetch = (async () => {
        const response = await fetchImpl(
          `https://dummyjson.com/products?limit=${DEFAULT_CATALOG_LIMIT}`,
          { signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS) }
        );
        if (!response.ok) {
          throw Object.assign(new Error("Product catalog is unavailable"), {
            statusCode: 502,
          });
        }

        const payload = await response.json();
        const products = Array.isArray(payload.products)
          ? payload.products
          : [];
        productCache = {
          products,
          expiresAt: Date.now() + cacheTtlMs,
        };
        return products;
      })().finally(() => {
        pendingCatalogFetch = null;
      });
    }

    return pendingCatalogFetch;
  }

  async function requireAuth(request, _response, next) {
    if (!verifyIdToken) {
      request.user = null;
      return next();
    }

    const authorization = request.headers.authorization || "";
    const match = /^Bearer\s+(.+)$/i.exec(authorization);
    if (!match) {
      return next(
        Object.assign(new Error("Please log in to continue."), {
          statusCode: 401,
        })
      );
    }

    try {
      request.user = await verifyIdToken(match[1].trim());
      return next();
    } catch (error) {
      return next(error);
    }
  }

  app.get("/api/health", (_request, response) => {
    response.json({ status: "ok" });
  });

  app.get("/api/products", async (request, response, next) => {
    const requestedLimit = Number.parseInt(
      String(request.query.limit ?? DEFAULT_CATALOG_LIMIT),
      10
    );
    const limit = Number.isInteger(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), DEFAULT_CATALOG_LIMIT)
      : DEFAULT_CATALOG_LIMIT;

    try {
      const catalog = await loadCatalog();
      const orderedByProductId = orderStore.getOrderedQuantitiesMap();
      const products = catalog
        .slice(0, limit)
        .map((product) =>
          applyRemainingStock(
            product,
            orderedByProductId.get(Number(product.id)) || 0
          )
        );
      response.json({ products, total: products.length, skip: 0, limit });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/products/:id", async (request, response, next) => {
    let productId;
    try {
      productId = parsePositiveId(request.params.id, "product ID");
    } catch (validationError) {
      return next(validationError);
    }

    try {
      const catalog = await loadCatalog();
      const match = catalog.find(
        (candidate) => Number(candidate.id) === productId
      );
      if (!match) {
        throw Object.assign(new Error(`Product ${productId} was not found.`), {
          statusCode: 404,
        });
      }

      const orderedByProductId = orderStore.getOrderedQuantitiesMap();
      const product = applyRemainingStock(
        match,
        orderedByProductId.get(productId) || 0
      );
      return response.json({ product });
    } catch (error) {
      return next(error);
    }
  });

  app.get("/api/orders", requireAuth, (request, response, next) => {
    const requestedLimit = Number.parseInt(
      String(request.query.limit ?? "50"),
      10
    );
    const limit = Number.isInteger(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 100)
      : 50;

    try {
      const orders = orderStore.listOrders({
        limit,
        userId: request.user?.uid ?? null,
      });
      return response.json({ orders });
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/orders", requireAuth, async (request, response, next) => {
    let normalizedItems;
    try {
      normalizedItems = validateOrderItems(request.body?.items);
    } catch (validationError) {
      return next(validationError);
    }

    try {
      const catalog = await loadCatalog();
      const catalogById = new Map(
        catalog.map((product) => [Number(product.id), product])
      );
      const order = orderStore.createOrder({
        items: normalizedItems,
        catalogById,
        user: request.user,
      });
      return response.status(201).json(order);
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/orders/:id/cancel", requireAuth, (request, response, next) => {
    let orderId;
    try {
      orderId = parsePositiveId(request.params.id, "order ID");
    } catch (validationError) {
      return next(validationError);
    }

    try {
      const order = orderStore.cancelOrder({
        orderId,
        userId: request.user?.uid ?? null,
      });
      return response.json({ order });
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/contact", (request, response, next) => {
    let payload;
    try {
      payload = validateContactPayload(request.body);
    } catch (validationError) {
      return next(validationError);
    }

    try {
      const submission = orderStore.createContactMessage(payload);
      return response.status(201).json({
        submission,
        message: "Thank you for contacting us! We will get back to you soon.",
      });
    } catch (error) {
      return next(error);
    }
  });

  app.use("/api", (_request, response) => {
    response.status(404).json({ message: "API endpoint not found." });
  });

  if (serveStaticDir && existsSync(join(serveStaticDir, "index.html"))) {
    app.use(express.static(serveStaticDir));
    app.use((request, response, next) => {
      if (
        request.method !== "GET" ||
        request.path === "/api" ||
        request.path.startsWith("/api/")
      ) {
        return next();
      }
      return response.sendFile(join(serveStaticDir, "index.html"));
    });
  }

  app.use((error, _request, response, _next) => {
    const status = error.statusCode || error.status || 500;
    if (status >= 500) {
      console.error("API request failed:", error.message);
    }
    response.status(status).json({
      message:
        status >= 500
          ? "The shopping service is temporarily unavailable."
          : error.message,
    });
  });

  return {
    app,
    database: orderStore.database,
    close: () => orderStore.close(),
  };
}

let defaultInstance = null;

/**
 * Return the lazily initialized Express app for serverless handlers.
 */
export function getDefaultApp() {
  if (!defaultInstance) {
    defaultInstance = createApp({
      firebaseProjectId:
        process.env.FIREBASE_PROJECT_ID ||
        process.env.VITE_FIREBASE_PROJECT_ID ||
        "",
    });
  }
  return defaultInstance.app;
}
