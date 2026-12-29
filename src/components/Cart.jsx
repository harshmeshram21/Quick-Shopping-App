import { useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import {
  increaseQuantity,
  decreaseQuantity,
  removeItem,
  clearCart,
  getMaxOrderQuantity,
} from "../features/cartSlice";
import { invalidateCatalog } from "../features/dataSlice";
import api from "../services/api";

function Cart() {
  const cartItems = useSelector((state) => state.cart.items);
  const dispatch = useDispatch();
  const [checkoutState, setCheckoutState] = useState("idle");
  const [order, setOrder] = useState(null);
  const [checkoutError, setCheckoutError] = useState("");
  const isSubmitting = checkoutState === "loading";

  // Calculate total payable amount
  const totalAmount = cartItems.reduce(
    (total, item) => total + (Number(item.price) || 0) * item.quantity,
    0
  );

  const handleCartMutation = (action) => {
    if (isSubmitting) return;
    setCheckoutError("");
    dispatch(action);
  };

  const handleCheckout = async () => {
    if (cartItems.length === 0 || isSubmitting) return;
    setCheckoutState("loading");
    setCheckoutError("");
    setOrder(null);

    try {
      const response = await api.post("/orders", {
        items: cartItems.map(({ id, quantity }) => ({ id, quantity })),
      });
      setOrder(response.data);
      dispatch(clearCart());
      dispatch(invalidateCatalog());
      setCheckoutState("succeeded");
    } catch (error) {
      setCheckoutError(
        error.response?.data?.message ||
          "Could not place the order. Please try again."
      );
      setCheckoutState("failed");
    }
  };

  return (
    <div className="container mx-auto p-4 md:p-5">
      <h2 className="text-xl md:text-2xl font-bold mb-4 text-center">
        Shopping Cart
      </h2>

      {order && (
        <div
          className="mx-auto mb-4 max-w-xl rounded-md border border-green-200 bg-green-50 p-4 text-center text-green-800"
          role="status"
        >
          <p className="font-semibold">
            Order #{order.id} placed successfully.
          </p>
          <p className="mt-1 text-sm">
            Total: ${Number(order.total).toFixed(2)}
          </p>
          <Link
            to="/orders"
            className="mt-2 inline-block text-sm font-medium text-green-900 underline hover:text-green-700"
          >
            View all orders
          </Link>
        </div>
      )}

      {cartItems.length === 0 ? (
        !order && (
          <p className="text-center text-gray-600">Your cart is empty.</p>
        )
      ) : (
        <>
          <ul className="space-y-3">
            {cartItems.map((item) => {
              const maxQty = getMaxOrderQuantity(item);
              const atLimit = item.quantity >= maxQty;
              return (
                <li
                  key={item.id}
                  className="p-3 bg-gray-100 rounded-md flex flex-col sm:flex-row justify-between items-center gap-2 shadow-sm transition duration-200 hover:bg-gray-200"
                >
                  <div className="text-center sm:text-left">
                    <Link
                      to={`/products/${item.id}`}
                      className="block font-medium text-sm sm:text-base hover:text-blue-600"
                    >
                      {item.title}
                    </Link>
                    <span className="text-gray-600 text-xs sm:text-sm">
                      Price: ${(Number(item.price) || 0).toFixed(2)} - Quantity:{" "}
                      {item.quantity}
                      {atLimit ? ` (max ${maxQty})` : ""}
                    </span>
                  </div>

                  {/* Buttons */}
                  <div className="flex gap-2 flex-wrap justify-center">
                    <button
                      className="px-3 py-1 bg-green-500 text-white rounded-md text-sm transition hover:bg-green-600 disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={() =>
                        handleCartMutation(increaseQuantity(item.id))
                      }
                      disabled={isSubmitting || atLimit}
                      title={
                        atLimit ? `Maximum quantity (${maxQty}) reached` : ""
                      }
                    >
                      +
                    </button>
                    <button
                      className="px-3 py-1 bg-red-500 text-white rounded-md text-sm transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={() =>
                        handleCartMutation(decreaseQuantity(item.id))
                      }
                      disabled={isSubmitting}
                    >
                      -
                    </button>
                    <button
                      className="px-3 py-1 bg-gray-500 text-white rounded-md text-sm transition hover:bg-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={() => handleCartMutation(removeItem(item.id))}
                      disabled={isSubmitting}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Total Amount */}
          <div className="mt-6 text-center">
            <h3 className="text-lg sm:text-xl font-semibold">
              Total Payable:{" "}
              <span className="text-blue-600">${totalAmount.toFixed(2)}</span>
            </h3>
          </div>

          {/* Clear Cart & Checkout Buttons */}
          <div className="flex justify-center mt-4">
            <div className="flex flex-wrap justify-center gap-3">
              <button
                className="px-4 py-2 bg-gray-500 text-white rounded-md text-sm sm:text-base transition hover:bg-gray-600 disabled:cursor-not-allowed disabled:opacity-60"
                onClick={() => handleCartMutation(clearCart())}
                disabled={isSubmitting}
              >
                Clear Cart
              </button>
              <button
                className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm sm:text-base transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                onClick={handleCheckout}
                disabled={isSubmitting}
              >
                {isSubmitting ? "Placing order..." : "Place order"}
              </button>
            </div>
          </div>
          {checkoutError && (
            <p className="mt-3 text-center text-sm text-red-600" role="alert">
              {checkoutError}
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default Cart;
