import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const defaultLocalDatabasePath = fileURLToPath(
  new URL("./data/orders.sqlite", import.meta.url)
);

/**
 * Resolve the SQLite file path for local development or serverless Vercel.
 */
export function resolveDatabasePath(explicitPath) {
  if (explicitPath) return resolve(explicitPath);
  if (process.env.ORDERS_DB_PATH) return resolve(process.env.ORDERS_DB_PATH);
  if (process.env.VERCEL) {
    return join(tmpdir(), "quick-shopping-orders.sqlite");
  }
  return defaultLocalDatabasePath;
}

function ensureColumn(database, tableName, columnName, columnDefinition) {
  const columns = database.prepare(`PRAGMA table_info(${tableName})`).all();
  const exists = columns.some((column) => column.name === columnName);
  if (!exists) {
    database.exec(
      `ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefinition}`
    );
  }
}

function openOrderDatabase(databasePath) {
  if (databasePath !== ":memory:") {
    mkdirSync(dirname(databasePath), { recursive: true });
  }

  const database = new DatabaseSync(databasePath);
  database.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      total REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'placed',
      user_id TEXT,
      user_email TEXT,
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
    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  ensureColumn(database, "orders", "status", "TEXT NOT NULL DEFAULT 'placed'");
  ensureColumn(database, "orders", "user_id", "TEXT");
  ensureColumn(database, "orders", "user_email", "TEXT");

  database.exec(`
    CREATE INDEX IF NOT EXISTS idx_order_items_product_id
      ON order_items(product_id);
    CREATE INDEX IF NOT EXISTS idx_orders_user_id
      ON orders(user_id);
  `);

  return database;
}

/**
 * Create a SQLite-backed store for orders, stock reservations, and contact messages.
 */
export function createOrderStore(explicitDatabasePath) {
  const databasePath =
    explicitDatabasePath === ":memory:"
      ? ":memory:"
      : resolveDatabasePath(explicitDatabasePath);
  const database = openOrderDatabase(databasePath);

  const orderedByProductStmt = database.prepare(`
    SELECT oi.product_id AS productId, COALESCE(SUM(oi.quantity), 0) AS ordered
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.status != 'cancelled'
    GROUP BY oi.product_id
  `);

  const orderedForProductStmt = database.prepare(`
    SELECT COALESCE(SUM(oi.quantity), 0) AS ordered
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE oi.product_id = ? AND o.status != 'cancelled'
  `);

  const insertOrderStmt = database.prepare(
    "INSERT INTO orders (total, status, user_id, user_email) VALUES (?, 'placed', ?, ?)"
  );
  const insertItemStmt = database.prepare(
    "INSERT INTO order_items (order_id, product_id, title, unit_price, quantity) VALUES (?, ?, ?, ?, ?)"
  );
  const selectOrderStmt = database.prepare(
    "SELECT id, total, status, user_id AS userId, created_at AS createdAt FROM orders WHERE id = ?"
  );
  const cancelOrderStmt = database.prepare(
    "UPDATE orders SET status = 'cancelled' WHERE id = ?"
  );
  const insertContactStmt = database.prepare(
    "INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)"
  );

  function getOrderedQuantitiesMap() {
    const rows = orderedByProductStmt.all();
    const orderedByProductId = new Map();
    for (const row of rows) {
      orderedByProductId.set(Number(row.productId), Number(row.ordered));
    }
    return orderedByProductId;
  }

  function createOrder({ items, catalogById, user = null }) {
    database.exec("BEGIN IMMEDIATE");
    try {
      const lines = items.map(({ id, quantity }) => {
        const product = catalogById.get(id);
        if (!product) {
          throw Object.assign(new Error(`Product ${id} was not found.`), {
            statusCode: 404,
          });
        }

        const { ordered } = orderedForProductStmt.get(id);
        const remainingStock = Math.max(
          0,
          (Number(product.stock) || 0) - Number(ordered || 0)
        );
        if (quantity > remainingStock) {
          throw Object.assign(
            new Error(`${product.title} does not have enough stock.`),
            { statusCode: 409 }
          );
        }

        return {
          id: product.id,
          title: product.title,
          unitPrice: Number(product.price),
          quantity,
        };
      });

      const total = Number(
        lines
          .reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)
          .toFixed(2)
      );
      const result = insertOrderStmt.run(
        total,
        user?.uid ?? null,
        user?.email ?? null
      );
      const orderId = Number(result.lastInsertRowid);

      for (const line of lines) {
        insertItemStmt.run(
          orderId,
          line.id,
          line.title,
          line.unitPrice,
          line.quantity
        );
      }

      database.exec("COMMIT");
      const created = selectOrderStmt.get(orderId);
      return {
        ...created,
        total: Number(created.total),
      };
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }

  function listOrders({ limit = 50, userId = null } = {}) {
    const orders = userId
      ? database
          .prepare(
            "SELECT id, total, status, user_id AS userId, created_at AS createdAt FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT ?"
          )
          .all(userId, limit)
      : database
          .prepare(
            "SELECT id, total, status, user_id AS userId, created_at AS createdAt FROM orders ORDER BY id DESC LIMIT ?"
          )
          .all(limit);

    if (orders.length === 0) {
      return [];
    }

    const placeholders = orders.map(() => "?").join(", ");
    const items = database
      .prepare(
        `SELECT id, order_id AS orderId, product_id AS productId, title, unit_price AS unitPrice, quantity
         FROM order_items
         WHERE order_id IN (${placeholders})
         ORDER BY id ASC`
      )
      .all(...orders.map((order) => order.id));

    const itemsByOrderId = new Map();
    for (const item of items) {
      const list = itemsByOrderId.get(item.orderId) || [];
      list.push({
        id: item.id,
        productId: item.productId,
        title: item.title,
        unitPrice: Number(item.unitPrice),
        quantity: item.quantity,
      });
      itemsByOrderId.set(item.orderId, list);
    }

    return orders.map((order) => ({
      id: order.id,
      total: Number(order.total),
      status: order.status,
      userId: order.userId,
      createdAt: order.createdAt,
      items: itemsByOrderId.get(order.id) || [],
    }));
  }

  function cancelOrder({ orderId, userId = null }) {
    database.exec("BEGIN IMMEDIATE");
    try {
      const existing = selectOrderStmt.get(orderId);
      if (!existing || (userId && existing.userId !== userId)) {
        throw Object.assign(new Error(`Order #${orderId} was not found.`), {
          statusCode: 404,
        });
      }
      if (existing.status === "cancelled") {
        throw Object.assign(
          new Error(`Order #${orderId} is already cancelled.`),
          { statusCode: 409 }
        );
      }

      cancelOrderStmt.run(orderId);
      database.exec("COMMIT");

      const updated = selectOrderStmt.get(orderId);
      return {
        ...updated,
        total: Number(updated.total),
      };
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }

  function createContactMessage({ name, email, subject, message }) {
    const result = insertContactStmt.run(name, email, subject, message);
    return database
      .prepare(
        "SELECT id, name, email, subject, message, created_at AS createdAt FROM contact_messages WHERE id = ?"
      )
      .get(Number(result.lastInsertRowid));
  }

  return {
    database,
    getOrderedQuantitiesMap,
    createOrder,
    listOrders,
    cancelOrder,
    createContactMessage,
    close: () => database.close(),
  };
}
