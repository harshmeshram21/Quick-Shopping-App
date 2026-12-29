import assert from "node:assert/strict";
import { generateKeyPairSync, createSign } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { PassThrough, Writable } from "node:stream";
import { afterEach, describe, it } from "node:test";
import { normalizeVercelApiRequest } from "../api/index.js";
import { createApp } from "../server/app.js";

function invokeApp(app, { method = "GET", url = "/", body = null, headers = {} }) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const request = new IncomingMessage(socket);
    request.method = method;
    request.url = url;

    const rawBody =
      body === null
        ? null
        : typeof body === "string"
          ? body
          : JSON.stringify(body);

    const requestHeaders = { ...headers };
    if (rawBody !== null) {
      const byteLength = Buffer.byteLength(rawBody);
      requestHeaders["content-type"] ||= "application/json";
      requestHeaders["content-length"] = String(byteLength);
    }
    request.headers = Object.fromEntries(
      Object.entries(requestHeaders).map(([key, value]) => [
        key.toLowerCase(),
        value,
      ])
    );

    const chunks = [];
    const output = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(Buffer.from(chunk));
        callback();
      },
    });
    output.cork = () => {};
    output.uncork = () => {};

    const response = new ServerResponse(request);
    response.assignSocket(output);
    response.on("finish", () => {
      const rawResponse = Buffer.concat(chunks).toString("utf8");
      const headerBoundary = rawResponse.indexOf("\r\n\r\n");
      const textBody =
        headerBoundary === -1
          ? rawResponse
          : rawResponse.slice(headerBoundary + 4);
      let json = null;
      try {
        json = textBody ? JSON.parse(textBody) : null;
      } catch {
        json = null;
      }
      resolve({ status: response.statusCode, text: textBody, json });
    });
    response.on("error", reject);

    app(request, response);

    if (rawBody !== null) {
      request.push(rawBody);
    }
    request.push(null);
  });
}

function createCatalogFetch(products, extraRoutes = {}) {
  let fetchCount = 0;
  const fetchImpl = async (url) => {
    if (extraRoutes[url]) {
      return extraRoutes[url]();
    }
    fetchCount += 1;
    return {
      ok: true,
      json: async () => ({ products }),
    };
  };
  return { fetchImpl, getFetchCount: () => fetchCount };
}

function signTestJwt({ privateKey, kid, payload }) {
  const header = Buffer.from(
    JSON.stringify({ alg: "RS256", kid, typ: "JWT" })
  ).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${body}`);
  const signature = signer.sign(privateKey).toString("base64url");
  return `${header}.${body}.${signature}`;
}

describe("Quick Shopping API", () => {
  const closers = [];
  const tempDirs = [];

  afterEach(() => {
    while (closers.length) {
      closers.pop()();
    }
    while (tempDirs.length) {
      rmSync(tempDirs.pop(), { recursive: true, force: true });
    }
  });

  it("responds with ok on /api/health", async () => {
    const { app, close } = createApp({ databasePath: ":memory:" });
    closers.push(close);

    const res = await invokeApp(app, { url: "/api/health" });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { status: "ok" });
  });

  it("calculates server prices, stores orders, deducts stock, and cancels orders", async () => {
    const { fetchImpl, getFetchCount } = createCatalogFetch([
      {
        id: 1,
        title: "Test Headphones",
        price: 49.99,
        stock: 3,
        availabilityStatus: "Low Stock",
      },
      {
        id: 2,
        title: "Test Mug",
        price: 12.5,
        stock: 10,
        availabilityStatus: "In Stock",
      },
    ]);

    const { app, database, close } = createApp({
      databasePath: ":memory:",
      fetchImpl,
    });
    closers.push(close);

    const firstOrder = await invokeApp(app, {
      method: "POST",
      url: "/api/orders",
      body: { items: [{ id: 1, quantity: 2 }, { id: 2, quantity: 1 }] },
    });
    assert.equal(firstOrder.status, 201);
    assert.equal(firstOrder.json.id, 1);
    assert.equal(firstOrder.json.total, 112.48);
    assert.equal(firstOrder.json.status, "placed");

    const productsAfterFirst = await invokeApp(app, { url: "/api/products" });
    assert.equal(productsAfterFirst.status, 200);
    assert.equal(productsAfterFirst.json.products[0].stock, 1);
    assert.equal(productsAfterFirst.json.products[1].stock, 9);
    assert.equal(getFetchCount(), 1);

    const singleProduct = await invokeApp(app, { url: "/api/products/1" });
    assert.equal(singleProduct.status, 200);
    assert.equal(singleProduct.json.product.stock, 1);

    const oversellOrder = await invokeApp(app, {
      method: "POST",
      url: "/api/orders",
      body: { items: [{ id: 1, quantity: 2 }] },
    });
    assert.equal(oversellOrder.status, 409);
    assert.match(oversellOrder.json.message, /does not have enough stock/i);

    const cancelRes = await invokeApp(app, {
      method: "POST",
      url: "/api/orders/1/cancel",
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json.order.status, "cancelled");

    const repeatCancel = await invokeApp(app, {
      method: "POST",
      url: "/api/orders/1/cancel",
    });
    assert.equal(repeatCancel.status, 409);

    const productsAfterCancel = await invokeApp(app, { url: "/api/products" });
    assert.equal(productsAfterCancel.json.products[0].stock, 3);

    const orderCount = database
      .prepare("SELECT COUNT(*) AS count FROM orders")
      .get();
    assert.equal(orderCount.count, 1);
  });

  it("rejects malformed JSON, non-numeric IDs, duplicates, and unknown products", async () => {
    const { fetchImpl } = createCatalogFetch([
      {
        id: 1,
        title: "Item One",
        price: 10,
        stock: 5,
        availabilityStatus: "Low Stock",
      },
    ]);
    const { app, close } = createApp({ databasePath: ":memory:", fetchImpl });
    closers.push(close);

    const badJson = await invokeApp(app, {
      method: "POST",
      url: "/api/orders",
      body: "{bad-json",
    });
    assert.equal(badJson.status, 400);

    const boolId = await invokeApp(app, {
      method: "POST",
      url: "/api/orders",
      body: { items: [{ id: true, quantity: 1 }] },
    });
    assert.equal(boolId.status, 400);

    const duplicateIds = await invokeApp(app, {
      method: "POST",
      url: "/api/orders",
      body: { items: [{ id: 1, quantity: 1 }, { id: 1, quantity: 1 }] },
    });
    assert.equal(duplicateIds.status, 400);

    const missingProduct = await invokeApp(app, {
      method: "POST",
      url: "/api/orders",
      body: { items: [{ id: 999, quantity: 1 }] },
    });
    assert.equal(missingProduct.status, 404);

    const invalidProductId = await invokeApp(app, { url: "/api/products/abc" });
    assert.equal(invalidProductId.status, 400);

    const unknownProductDetail = await invokeApp(app, {
      url: "/api/products/999",
    });
    assert.equal(unknownProductDetail.status, 404);
  });

  it("lists orders newest-first with line items and handles contact messages", async () => {
    const { fetchImpl } = createCatalogFetch([
      {
        id: 1,
        title: "Desk Lamp",
        price: 24.5,
        stock: 10,
        availabilityStatus: "In Stock",
      },
      {
        id: 2,
        title: "Coffee Beans",
        price: 15,
        stock: 10,
        availabilityStatus: "In Stock",
      },
    ]);
    const { app, close } = createApp({ databasePath: ":memory:", fetchImpl });
    closers.push(close);

    const initialList = await invokeApp(app, { url: "/api/orders" });
    assert.equal(initialList.status, 200);
    assert.deepEqual(initialList.json, { orders: [] });

    await invokeApp(app, {
      method: "POST",
      url: "/api/orders",
      body: { items: [{ id: 1, quantity: 1 }] },
    });
    await invokeApp(app, {
      method: "POST",
      url: "/api/orders",
      body: { items: [{ id: 2, quantity: 2 }] },
    });

    const populatedList = await invokeApp(app, { url: "/api/orders" });
    assert.equal(populatedList.status, 200);
    assert.equal(populatedList.json.orders.length, 2);
    assert.equal(populatedList.json.orders[0].id, 2);
    assert.equal(populatedList.json.orders[0].total, 30);
    assert.equal(populatedList.json.orders[0].status, "placed");
    assert.deepEqual(populatedList.json.orders[0].items, [
      {
        id: 2,
        productId: 2,
        title: "Coffee Beans",
        unitPrice: 15,
        quantity: 2,
      },
    ]);

    const badContact = await invokeApp(app, {
      method: "POST",
      url: "/api/contact",
      body: { name: "Ada", email: "not-an-email", message: "Hi" },
    });
    assert.equal(badContact.status, 400);

    const validContact = await invokeApp(app, {
      method: "POST",
      url: "/api/contact",
      body: {
        name: "Ada",
        email: "ada@example.com",
        subject: "Support",
        message: "Great store!",
      },
    });
    assert.equal(validContact.status, 201);
    assert.equal(validContact.json.submission.email, "ada@example.com");

    const unknownApi = await invokeApp(app, { url: "/api/does-not-exist" });
    assert.equal(unknownApi.status, 404);
    assert.equal(unknownApi.json.message, "API endpoint not found.");
  });

  it("verifies Firebase RS256 tokens and isolates orders per user", async () => {
    const { publicKey, privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
    });
    const publicPem = publicKey.export({ type: "spki", format: "pem" });
    const projectId = "demo-project-123";
    const certsUrl =
      "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

    const { fetchImpl } = createCatalogFetch(
      [
        {
          id: 1,
          title: "Wireless Mouse",
          price: 25,
          stock: 5,
          availabilityStatus: "Low Stock",
        },
      ],
      {
        [certsUrl]: async () => ({
          ok: true,
          headers: new Headers({ "cache-control": "public, max-age=3600" }),
          json: async () => ({ "test-kid": publicPem }),
        }),
      }
    );

    const { app, close } = createApp({
      databasePath: ":memory:",
      fetchImpl,
      firebaseProjectId: projectId,
    });
    closers.push(close);

    const unauthOrders = await invokeApp(app, { url: "/api/orders" });
    assert.equal(unauthOrders.status, 401);

    const now = Math.floor(Date.now() / 1000);
    const aliceToken = signTestJwt({
      privateKey,
      kid: "test-kid",
      payload: {
        aud: projectId,
        iss: `https://securetoken.google.com/${projectId}`,
        sub: "alice-uid",
        email: "alice@example.com",
        iat: now - 10,
        exp: now + 3600,
      },
    });
    const bobToken = signTestJwt({
      privateKey,
      kid: "test-kid",
      payload: {
        aud: projectId,
        iss: `https://securetoken.google.com/${projectId}`,
        sub: "bob-uid",
        email: "bob@example.com",
        iat: now - 10,
        exp: now + 3600,
      },
    });

    const aliceOrder = await invokeApp(app, {
      method: "POST",
      url: "/api/orders",
      headers: { Authorization: `Bearer ${aliceToken}` },
      body: { items: [{ id: 1, quantity: 1 }] },
    });
    assert.equal(aliceOrder.status, 201);
    assert.equal(aliceOrder.json.userId, "alice-uid");

    const aliceList = await invokeApp(app, {
      url: "/api/orders",
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    assert.equal(aliceList.status, 200);
    assert.equal(aliceList.json.orders.length, 1);

    const bobList = await invokeApp(app, {
      url: "/api/orders",
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    assert.equal(bobList.status, 200);
    assert.equal(bobList.json.orders.length, 0);

    const bobCancelAlice = await invokeApp(app, {
      method: "POST",
      url: "/api/orders/1/cancel",
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    assert.equal(bobCancelAlice.status, 404);
  });

  it("migrates legacy SQLite orders table without losing existing rows", async () => {
    const dir = mkdtempSync(join(tmpdir(), "qs-migrate-"));
    tempDirs.push(dir);
    const dbPath = join(dir, "legacy.sqlite");

    const legacyDb = new DatabaseSync(dbPath);
    legacyDb.exec(`
      CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        total REAL NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO orders (total) VALUES (42.5);
    `);
    legacyDb.close();

    const { app, database, close } = createApp({ databasePath: dbPath });
    closers.push(close);

    const res = await invokeApp(app, { url: "/api/orders" });
    assert.equal(res.status, 200);
    assert.equal(res.json.orders.length, 1);
    assert.equal(res.json.orders[0].total, 42.5);
    assert.equal(res.json.orders[0].status, "placed");

    const columns = database.prepare("PRAGMA table_info(orders)").all();
    assert.ok(columns.some((col) => col.name === "status"));
    assert.ok(columns.some((col) => col.name === "user_id"));
  });

  it("normalizes Vercel rewrite paths in api/index.js", () => {
    const rewritten = {
      url: "/api/index?__vercel_path=orders%2F1%2Fcancel&debug=1",
    };
    normalizeVercelApiRequest(rewritten);
    assert.equal(rewritten.url, "/api/orders/1/cancel?debug=1");

    const direct = {
      url: "/api/products?limit=20&__vercel_path=products",
    };
    normalizeVercelApiRequest(direct);
    assert.equal(direct.url, "/api/products?limit=20");
  });
});
