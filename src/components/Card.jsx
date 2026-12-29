import PropTypes from "prop-types";
import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  addItem,
  getMaxOrderQuantity,
  selectCartItems,
} from "../features/cartSlice";

function Card({ product }) {
  const dispatch = useDispatch();
  const cartItems = useSelector(selectCartItems);
  const [loading, setLoading] = useState(false);

  const inCartQty =
    cartItems.find((item) => item.id === product.id)?.quantity || 0;
  const maxOrderQty = getMaxOrderQuantity(product);
  const isOutOfStock = product.stock <= 0 || maxOrderQty <= 0;
  const isAtMax = !isOutOfStock && inCartQty >= maxOrderQty;

  const handleAddCard = () => {
    if (isOutOfStock || isAtMax || loading) return;
    setLoading(true);
    dispatch(addItem({ ...product, quantity: 1 }));

    setTimeout(() => {
      setLoading(false);
    }, 300);
  };

  let buttonLabel = "Add to Cart";
  if (loading) buttonLabel = "Adding...";
  else if (isOutOfStock) buttonLabel = "Out of Stock";
  else if (isAtMax) buttonLabel = "Max in Cart";

  return (
    <div className="bg-amber-50 border border-gray-300 shadow-md rounded-lg w-68 h-[420px] p-3 flex flex-col justify-between transition-transform duration-200 hover:scale-105">
      {/* Product Image */}
      <Link to={`/products/${product.id}`} className="block">
        <img
          src={product.thumbnail}
          alt={product.title}
          loading="lazy"
          className="w-full h-32 object-contain rounded-md"
        />
      </Link>

      {/* Product Title */}
      <div className="flex flex-col items-center text-center mt-4">
        <Link
          to={`/products/${product.id}`}
          className="text-md font-semibold text-gray-800 hover:text-blue-600 line-clamp-2"
        >
          {product.title}
        </Link>
      </div>

      {/* Product Details */}
      <div className="flex flex-col items-center text-center space-y-1 flex-grow justify-center">
        {product.brand && (
          <p className="text-sm text-gray-600">
            Brand: <span className="font-medium">{product.brand}</span>
          </p>
        )}
        <p className="text-sm text-gray-600">
          Price:{" "}
          <span className="text-blue-600 font-bold">
            ${Number(product.price).toFixed(2)}
          </span>
        </p>
        <p className="text-sm text-gray-600">
          Stock:{" "}
          <span
            className={product.stock > 5 ? "text-green-600" : "text-red-600"}
          >
            {product.availabilityStatus} ({product.stock})
          </span>
        </p>
        <p className="text-xs text-gray-500 text-center">⭐ {product.rating}</p>
      </div>

      {/* Footer Section */}
      <div className="flex justify-evenly text-xs text-gray-500 border-t pt-1 mt-2 gap-2">
        <span className="truncate">SKU: {product.sku}</span>
        <span className="truncate">Warranty: {product.warrantyInformation}</span>
      </div>

      {/* Add to Cart Button */}
      <button
        type="button"
        onClick={handleAddCard}
        className="mt-3 bg-blue-600 text-white py-1 px-4 rounded-md hover:bg-blue-700 transition mb-2 disabled:bg-gray-400 disabled:cursor-not-allowed"
        disabled={loading || isOutOfStock || isAtMax}
      >
        {buttonLabel}
      </button>
    </div>
  );
}

// PropTypes validation
Card.propTypes = {
  product: PropTypes.shape({
    id: PropTypes.number.isRequired,
    thumbnail: PropTypes.string.isRequired,
    title: PropTypes.string.isRequired,
    brand: PropTypes.string,
    price: PropTypes.number.isRequired,
    stock: PropTypes.number.isRequired,
    availabilityStatus: PropTypes.string.isRequired,
    rating: PropTypes.number.isRequired,
    sku: PropTypes.string,
    warrantyInformation: PropTypes.string,
  }).isRequired,
};

export default Card;
