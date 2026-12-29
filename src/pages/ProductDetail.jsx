import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import Loading from "../components/Loading";
import {
  addItem,
  getMaxOrderQuantity,
  selectCartItems,
} from "../features/cartSlice";
import api from "../services/api";

function ProductDetail() {
  const { id } = useParams();
  const numericId = Number.parseInt(id || "", 10);
  const dispatch = useDispatch();
  const cachedProduct = useSelector((state) =>
    state.data.items.find((item) => item.id === numericId)
  );
  const cartItems = useSelector(selectCartItems);

  const [product, setProduct] = useState(cachedProduct || null);
  const [status, setStatus] = useState(cachedProduct ? "succeeded" : "loading");
  const [error, setError] = useState("");
  const [selectedImage, setSelectedImage] = useState(
    cachedProduct?.images?.[0] || cachedProduct?.thumbnail || ""
  );
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadProduct() {
      if (!Number.isSafeInteger(numericId) || numericId < 1) {
        setError("Invalid product ID.");
        setStatus("failed");
        return;
      }

      if (!cachedProduct) {
        setStatus("loading");
      }
      setError("");

      try {
        const response = await api.get(`/products/${numericId}`);
        if (cancelled) return;
        const fetched = response.data?.product;
        if (!fetched) {
          throw new Error("Product not found.");
        }
        setProduct(fetched);
        setSelectedImage(fetched.images?.[0] || fetched.thumbnail || "");
        setStatus("succeeded");
      } catch (err) {
        if (cancelled) return;
        if (!cachedProduct) {
          setError(
            err.response?.data?.message ||
              err.message ||
              "Could not load product details."
          );
          setStatus("failed");
        }
      }
    }

    loadProduct();
    return () => {
      cancelled = true;
    };
  }, [numericId, cachedProduct]);

  if (status === "loading") return <Loading />;

  if (status === "failed" || !product) {
    return (
      <div className="container mx-auto max-w-3xl p-6 text-center">
        <p className="text-lg font-semibold text-red-600 mb-4" role="alert">
          {error || "Product not found."}
        </p>
        <Link
          to="/home"
          className="inline-block px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 transition"
        >
          Back to products
        </Link>
      </div>
    );
  }

  const gallery =
    Array.isArray(product.images) && product.images.length > 0
      ? product.images
      : [product.thumbnail].filter(Boolean);
  const inCartQty =
    cartItems.find((item) => item.id === product.id)?.quantity || 0;
  const maxOrderQty = getMaxOrderQuantity(product);
  const remainingAddable = Math.max(0, maxOrderQty - inCartQty);
  const effectiveQty = Math.min(quantity, Math.max(1, remainingAddable));

  const handleAddToCart = () => {
    if (remainingAddable <= 0) return;
    dispatch(addItem({ ...product, quantity: effectiveQty }));
    setQuantity(1);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1500);
  };

  return (
    <div className="container mx-auto max-w-5xl p-4 md:p-6">
      <Link
        to="/home"
        className="inline-block text-sm text-blue-600 hover:underline mb-4"
      >
        ← Back to products
      </Link>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <div>
          <div className="flex items-center justify-center rounded-lg bg-gray-50 p-4 h-72">
            <img
              src={selectedImage || product.thumbnail}
              alt={product.title}
              className="max-h-64 object-contain"
            />
          </div>
          {gallery.length > 1 && (
            <div className="flex flex-wrap gap-2 mt-3">
              {gallery.map((imgUrl, index) => (
                <button
                  key={imgUrl}
                  type="button"
                  onClick={() => setSelectedImage(imgUrl)}
                  aria-label={`View image ${index + 1}`}
                  className={`border rounded p-1 h-16 w-16 bg-gray-50 ${
                    selectedImage === imgUrl
                      ? "border-blue-600 ring-1 ring-blue-600"
                      : "border-gray-200"
                  }`}
                >
                  <img
                    src={imgUrl}
                    alt=""
                    className="h-full w-full object-contain"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
              {product.category && (
                <span className="rounded bg-gray-100 px-2 py-0.5 uppercase tracking-wide">
                  {product.category}
                </span>
              )}
              {product.brand && <span>Brand: {product.brand}</span>}
            </div>

            <h1 className="text-2xl font-bold text-gray-900">
              {product.title}
            </h1>

            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-bold text-blue-600">
                ${Number(product.price).toFixed(2)}
              </span>
              {Number(product.discountPercentage) > 0 && (
                <span className="text-sm font-medium text-green-700">
                  {Number(product.discountPercentage).toFixed(0)}% off
                </span>
              )}
            </div>

            <p className="text-sm text-gray-600 leading-relaxed">
              {product.description}
            </p>

            <div className="grid grid-cols-2 gap-2 text-sm text-gray-600 pt-2">
              <p>
                Rating: <span className="font-medium">⭐ {product.rating}</span>
              </p>
              <p>
                Stock:{" "}
                <span
                  className={
                    product.stock > 5
                      ? "font-medium text-green-600"
                      : "font-medium text-red-600"
                  }
                >
                  {product.availabilityStatus} ({product.stock})
                </span>
              </p>
              {product.sku && <p>SKU: {product.sku}</p>}
              {product.warrantyInformation && (
                <p>Warranty: {product.warrantyInformation}</p>
              )}
              {product.shippingInformation && (
                <p className="col-span-2">
                  Shipping: {product.shippingInformation}
                </p>
              )}
            </div>
          </div>

          <div className="border-t border-gray-100 pt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="detail-quantity"
                className="text-sm font-medium text-gray-700"
              >
                Quantity
              </label>
              <input
                id="detail-quantity"
                type="number"
                min={1}
                max={Math.max(1, remainingAddable)}
                value={effectiveQty}
                disabled={remainingAddable <= 0}
                onChange={(event) => {
                  const next = Number.parseInt(event.target.value, 10);
                  if (Number.isFinite(next)) {
                    setQuantity(
                      Math.max(1, Math.min(remainingAddable || 1, next))
                    );
                  }
                }}
                className="w-20 px-2 py-1.5 border border-gray-300 rounded-md text-sm"
              />
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={remainingAddable <= 0}
                className="px-5 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 transition disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {product.stock <= 0
                  ? "Out of Stock"
                  : remainingAddable <= 0
                    ? "Max in Cart"
                    : addedFeedback
                      ? "Added to Cart!"
                      : "Add to Cart"}
              </button>
            </div>
            {inCartQty > 0 && (
              <p className="text-xs text-gray-500">
                Currently in cart: {inCartQty} (max {maxOrderQty} per order)
              </p>
            )}
          </div>
        </div>
      </div>

      {Array.isArray(product.reviews) && product.reviews.length > 0 && (
        <section className="mt-8 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Customer Reviews
          </h2>
          <ul className="divide-y divide-gray-100 space-y-3">
            {product.reviews.map((review, index) => (
              <li key={`${review.reviewerEmail || index}`} className="pt-3 first:pt-0">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-gray-800">
                    {review.reviewerName || "Customer"}
                  </span>
                  <span className="text-gray-600">⭐ {review.rating}</span>
                </div>
                <p className="text-sm text-gray-600 mt-1">{review.comment}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default ProductDetail;
