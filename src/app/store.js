import { configureStore } from "@reduxjs/toolkit";
import dataReducer from "../features/dataSlice";
import cartReducer, { saveCartItems } from "../features/cartSlice";

export function createAppStore(preloadedState) {
  const store = configureStore({
    reducer: {
      data: dataReducer,
      cart: cartReducer,
    },
    preloadedState,
  });

  store.subscribe(() => {
    saveCartItems(store.getState().cart.items);
  });

  return store;
}

const store = createAppStore();

export default store;
