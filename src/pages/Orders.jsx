import { useCallback, useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import Loading from "../components/Loading";
import { invalidateCatalog } from "../features/dataSlice";
import api from "../services/api";

function formatOrderDate(createdAt) {
  if (!createdAt) return "";
  const isoTimestamp = createdAt.includes("T")
    ? createdAt
    : `${createdAt.replace(" ", "T")}Z`;
  const parsedDate = new Date(isoTimestamp);
  if (Number.isNaN(parsedDate.getTime())) return createdAt;
  return parsedDate.toLocaleString();
}

function Orders() {
  const dispatch = useDispatch();
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [cancellingId, setCancellingId] = useState(null);
  const [actionError, setActionError] = useState("");

  const loadOrders = useCallback(async () => {
    setStatus("loading");
    setError("");
    setActionError("");

    try {
      const response = await api.get("/orders");
      const fetchedOrders = response.data?.orders;
      if (!Array.isArray(fetchedOrders)) {
        throw new Error("Unexpected orders response from the API.");
      }
      setOrders(fetchedOrders);
      setStatus("succeeded");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Could not load orders. Please try again."
      );
      setStatus("failed");
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleCancelOrder = async (orderId) => {
    if (cancellingId !== null) return;
    setCancellingId(orderId);
    setActionError("");

    try {
      const response = await api.post(`/orders/${orderId}/cancel`);
      const updated = response.data?.order;
      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId
            ? { ...order, status: updated?.status || "cancelled" }
            : order
        )
      );
      dispatch(invalidateCatalog());
    } catch (err) {
      setActionError(
        err.response?.data?.message ||
          "Could not cancel the order. Please try again."
      );
    } finally {
      setCancellingId(null);
    }
  };

  if (status === "loading") return <Loading />;

  if (status === "failed") {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20 px-4">
        <p className="text-lg font-semibold text-red-600 text-center" role="alert">
          {error}
        </p>
        <button
          type="button"
          onClick={loadOrders}
          className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 transition"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-4xl p-4 md:p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl md:text-2xl font-bold text-gray-800">
          Your Orders
        </h2>
        <button
          type="button"
          onClick={loadOrders}
          className="px-3 py-1.5 bg-gray-100 text-gray-700 border border-gray-300 rounded-md text-sm hover:bg-gray-200 transition"
        >
          Refresh
        </button>
      </div>

      {actionError && (
        <p
          className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          role="alert"
        >
          {actionError}
        </p>
      )}

      {orders.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-8 text-center">
          <p className="text-gray-600 mb-4">No orders placed yet.</p>
          <Link
            to="/home"
            className="inline-block px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 transition"
          >
            Browse products
          </Link>
        </div>
      ) : (
        <ul className="space-y-4">
          {orders.map((order) => {
            const isCancelled = order.status === "cancelled";
            return (
              <li
                key={order.id}
                className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3 mb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-gray-900">
                        Order #{order.id}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          isCancelled
                            ? "bg-gray-100 text-gray-600"
                            : "bg-green-100 text-green-700"
                        }`}
                      >
                        {isCancelled ? "Cancelled" : "Placed"}
                      </span>
                    </div>
                    {order.createdAt && (
                      <p className="text-xs text-gray-500 mt-0.5">
                        {formatOrderDate(order.createdAt)}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-base font-bold text-blue-600">
                      ${Number(order.total).toFixed(2)}
                    </span>
                    {!isCancelled && (
                      <button
                        type="button"
                        onClick={() => handleCancelOrder(order.id)}
                        disabled={cancellingId !== null}
                        className="px-3 py-1 bg-red-50 text-red-600 border border-red-200 rounded-md text-xs font-medium hover:bg-red-100 transition disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {cancellingId === order.id
                          ? "Cancelling..."
                          : "Cancel Order"}
                      </button>
                    )}
                  </div>
                </div>

                <ul className="divide-y divide-gray-100 text-sm">
                  {order.items.map((item) => {
                    const unitPrice = Number(item.unitPrice) || 0;
                    const lineTotal = unitPrice * item.quantity;
                    return (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-gray-700"
                      >
                        <span>
                          {item.title}{" "}
                          <span className="text-gray-500">
                            × {item.quantity} (${unitPrice.toFixed(2)} each)
                          </span>
                        </span>
                        <span className="font-medium text-gray-900">
                          ${lineTotal.toFixed(2)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default Orders;
