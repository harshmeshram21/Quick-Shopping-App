import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createAppStore } from "../src/app/store";
import CardList from "../src/components/CardList";
import Cart from "../src/components/Cart";
import Contact from "../src/components/Contact";
import { CART_STORAGE_KEY } from "../src/features/cartSlice";
import Orders from "../src/pages/Orders";
import ProductDetail from "../src/pages/ProductDetail";
import api from "../src/services/api";

vi.mock("../src/services/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

const sampleProducts = [
  {
    id: 1,
    title: "Wireless Mouse",
    brand: "LogiTech",
    category: "electronics",
    description: "Ergonomic wireless mouse",
    price: 25,
    discountPercentage: 10,
    stock: 2,
    availabilityStatus: "Low Stock",
    rating: 4.8,
    sku: "MOUSE-1",
    warrantyInformation: "1 year",
    thumbnail: "https://example.com/mouse.jpg",
    images: ["https://example.com/mouse.jpg"],
    reviews: [
      { reviewerName: "Sam", rating: 5, comment: "Works great!" },
    ],
  },
  {
    id: 2,
    title: "Ceramic Mug",
    brand: "HomeCraft",
    category: "kitchen",
    description: "Matte ceramic mug",
    price: 12,
    stock: 0,
    availabilityStatus: "Out of Stock",
    rating: 4.1,
    sku: "MUG-2",
    warrantyInformation: "No warranty",
    thumbnail: "https://example.com/mug.jpg",
  },
];

function renderWithApp(ui, { preloadedState, route = "/" } = {}) {
  const store = createAppStore(preloadedState);
  return {
    store,
    ...render(
      <Provider store={store}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </Provider>
    ),
  };
}

describe("Quick Shopping UI", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("filters, searches, and sorts products in CardList and blocks out-of-stock adds", async () => {
    api.get.mockResolvedValueOnce({ data: { products: sampleProducts } });

    renderWithApp(<CardList />);

    expect(await screen.findByText("Wireless Mouse")).toBeInTheDocument();
    expect(screen.getByText("Ceramic Mug")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Out of Stock" })).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Filter by category"), {
      target: { value: "electronics" },
    });
    expect(screen.getByText("Wireless Mouse")).toBeInTheDocument();
    expect(screen.queryByText("Ceramic Mug")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Search products"), {
      target: { value: "nonexistent" },
    });
    expect(
      screen.getByText("No products match your filters.")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByText("Ceramic Mug")).toBeInTheDocument();
  });

  it("persists cart items to localStorage, enforces stock caps, and checks out", async () => {
    api.post.mockResolvedValueOnce({
      data: { id: 7, total: 50, status: "placed" },
    });

    const { store } = renderWithApp(<Cart />, {
      preloadedState: {
        cart: {
          items: [
            {
              id: 1,
              title: "Wireless Mouse",
              price: 25,
              stock: 2,
              quantity: 1,
            },
          ],
        },
        data: { items: sampleProducts, status: "succeeded", error: null },
      },
    });

    const plusBtn = screen.getByRole("button", { name: "+" });
    fireEvent.click(plusBtn);
    expect(screen.getByText(/Quantity: 2 \(max 2\)/)).toBeInTheDocument();
    expect(plusBtn).toBeDisabled();

    const stored = JSON.parse(window.localStorage.getItem(CART_STORAGE_KEY));
    expect(stored[0].quantity).toBe(2);

    fireEvent.click(screen.getByRole("button", { name: "Place order" }));

    expect(
      await screen.findByText("Order #7 placed successfully.")
    ).toBeInTheDocument();
    expect(store.getState().cart.items).toHaveLength(0);
    expect(store.getState().data.status).toBe("idle");
  });

  it("renders product detail and reviews from API", async () => {
    api.get.mockResolvedValueOnce({ data: { product: sampleProducts[0] } });

    renderWithApp(
      <Routes>
        <Route path="/products/:id" element={<ProductDetail />} />
      </Routes>,
      { route: "/products/1" }
    );

    expect(await screen.findByText("Wireless Mouse")).toBeInTheDocument();
    expect(screen.getByText("Works great!")).toBeInTheDocument();
  });

  it("cancels an order and updates status on Orders page", async () => {
    api.get.mockResolvedValueOnce({
      data: {
        orders: [
          {
            id: 4,
            total: 25,
            status: "placed",
            createdAt: "2026-12-29 05:36:37",
            items: [
              {
                id: 9,
                productId: 1,
                title: "Wireless Mouse",
                unitPrice: 25,
                quantity: 1,
              },
            ],
          },
        ],
      },
    });
    api.post.mockResolvedValueOnce({
      data: { order: { id: 4, status: "cancelled" } },
    });

    const { store } = renderWithApp(<Orders />, {
      preloadedState: {
        cart: { items: [] },
        data: { items: sampleProducts, status: "succeeded", error: null },
      },
    });

    expect(await screen.findByText("Order #4")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel Order" }));

    await waitFor(() => {
      expect(screen.getByText("Cancelled")).toBeInTheDocument();
    });
    expect(store.getState().data.status).toBe("idle");
  });

  it("submits Contact form to /api/contact and shows confirmation", async () => {
    api.post.mockResolvedValueOnce({
      data: { message: "Message received!" },
    });

    renderWithApp(<Contact />);

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Ada Lovelace" },
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "ada@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "Hello support" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Message" }));

    expect(await screen.findByText("Message received!")).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith("/contact", {
      name: "Ada Lovelace",
      email: "ada@example.com",
      subject: "",
      message: "Hello support",
    });
  });
});
