import { createSelector, createSlice } from "@reduxjs/toolkit";

export const CART_STORAGE_KEY = "quick-shopping-cart";
export const MAX_ORDER_ITEM_QUANTITY = 20;

export function getMaxOrderQuantity(item) {
  if (item && typeof item.stock === "number" && Number.isFinite(item.stock)) {
    return Math.max(0, Math.min(MAX_ORDER_ITEM_QUANTITY, item.stock));
  }
  return MAX_ORDER_ITEM_QUANTITY;
}

export function loadCartItems() {
  try {
    if (typeof window === "undefined" || !window.localStorage) return [];
    const serialized = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!serialized) return [];
    const parsed = JSON.parse(serialized);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCartItems(items) {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

const cartSlice = createSlice({
  name: "cart",
  initialState: {
    items: loadCartItems(),
  },
  reducers: {
    addItem: (state, action) => {
      const payload = action.payload;
      const maxQuantity = getMaxOrderQuantity(payload);
      if (maxQuantity <= 0) return;

      const requestedQty = Math.max(1, Number(payload.quantity) || 1);
      const existing = state.items.find((item) => item.id === payload.id);
      if (existing) {
        if (typeof payload.stock === "number") {
          existing.stock = payload.stock;
        }
        existing.quantity = Math.min(
          maxQuantity,
          existing.quantity + requestedQty
        );
      } else {
        state.items.push({
          ...payload,
          quantity: Math.min(maxQuantity, requestedQty),
        });
      }
    },
    removeItem: (state, action) => {
      state.items = state.items.filter((item) => item.id !== action.payload);
    },
    clearCart: (state) => {
      state.items = [];
    },
    increaseQuantity: (state, action) => {
      const item = state.items.find((candidate) => candidate.id === action.payload);
      if (!item) return;
      const maxQuantity = getMaxOrderQuantity(item);
      if (item.quantity < maxQuantity) {
        item.quantity += 1;
      }
    },
    decreaseQuantity: (state, action) => {
      const item = state.items.find((candidate) => candidate.id === action.payload);
      if (item && item.quantity > 1) {
        item.quantity -= 1;
      } else {
        state.items = state.items.filter((candidate) => candidate.id !== action.payload);
      }
    },
  },
});

export const {
  addItem,
  increaseQuantity,
  decreaseQuantity,
  clearCart,
  removeItem,
} = cartSlice.actions;

export const selectCartItems = (state) => state.cart.items;

export const selectCartCount = createSelector([selectCartItems], (items) =>
  items.reduce((sum, item) => sum + item.quantity, 0)
);

export default cartSlice.reducer;
