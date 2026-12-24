import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

// Lightweight React hook shim so CartProvider's real useSyncExternalStore,
// getSnapshot, writeCart, addItem, and updateQty logic run in Node without jsdom.
let activeStateValue: unknown = false;
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: (initial: unknown) => [
      activeStateValue ?? initial,
      (next: unknown) => {
        activeStateValue = next;
      },
    ],
    useSyncExternalStore: (
      _subscribe: () => () => void,
      getSnapshot: () => unknown,
    ) => getSnapshot(),
    useMemo: <T,>(factory: () => T) => factory(),
    useContext: () => null,
  };
});

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    get length() {
      return store.size;
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
  };
}

function createFakeWindow(storage: Storage) {
  return {
    localStorage: storage,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
}

async function mountCartProvider() {
  const { CartProvider } = await import("@/lib/cart/cart-context");
  const element = CartProvider({ children: null as ReactNode }) as {
    props: {
      value: {
        items: Array<{
          productId: number;
          slug: string;
          title: string;
          salePrice: number;
          imageUrl: string | null;
          stockQuantity: number;
          qty: number;
        }>;
        totalItems: number;
        subtotal: number;
        addItem: (
          item: {
            productId: number;
            slug: string;
            title: string;
            salePrice: number;
            imageUrl: string | null;
            stockQuantity: number;
          },
          qty?: number,
        ) => void;
        updateQty: (productId: number, qty: number) => void;
        clearCart: () => void;
      };
    };
  };
  return element.props.value;
}

describe("CartProvider localStorage persistence", () => {
  let storage: Storage;

  beforeEach(() => {
    vi.resetModules();
    activeStateValue = false;
    storage = createMemoryStorage();
    vi.stubGlobal("window", createFakeWindow(storage));
  });

  it("saves 2 products to localStorage and restores them across reload/remount", async () => {
    const firstMount = await mountCartProvider();

    firstMount.addItem(
      {
        productId: 1,
        slug: "royal-kemp-bridal-set",
        title: "Royal Kemp Bridal Set",
        salePrice: 4500,
        imageUrl: "https://ik.imagekit.io/nitya/products/kemp.webp",
        stockQuantity: 3,
      },
      2,
    );
    firstMount.addItem(
      {
        productId: 2,
        slug: "moti-peshwai-thushi",
        title: "Moti Peshwai Thushi",
        salePrice: 1250,
        imageUrl: null,
        stockQuantity: 5,
      },
      1,
    );

    // Confirm data was written to localStorage under CART_STORAGE_KEY
    const raw = storage.getItem("nitya_jewellery_cart_v1");
    expect(raw).not.toBeNull();

    // Simulate a full page reload by resetting module cache while preserving localStorage
    vi.resetModules();
    const reloadedMount = await mountCartProvider();

    expect(reloadedMount.items).toHaveLength(2);
    expect(reloadedMount.items[0]).toMatchObject({
      productId: 1,
      title: "Royal Kemp Bridal Set",
      salePrice: 4500,
      stockQuantity: 3,
      qty: 2,
    });
    expect(reloadedMount.items[1]).toMatchObject({
      productId: 2,
      title: "Moti Peshwai Thushi",
      salePrice: 1250,
      stockQuantity: 5,
      qty: 1,
    });
    expect(reloadedMount.totalItems).toBe(3);
    expect(reloadedMount.subtotal).toBe(10250);
  });

  it("clamps qty to stockQuantity on addItem (initial, repeat) and updateQty", async () => {
    const cart = await mountCartProvider();

    const item = {
      productId: 10,
      slug: "peacock-jhumka",
      title: "Peacock Jhumka",
      salePrice: 450,
      imageUrl: null,
      stockQuantity: 2,
    };

    // Adding more than available stock clamps to stockQuantity (2)
    cart.addItem(item, 5);
    let refreshed = await mountCartProvider();
    expect(refreshed.items[0]?.qty).toBe(2);

    // Adding again stays clamped at stockQuantity (2)
    refreshed.addItem(item, 3);
    refreshed = await mountCartProvider();
    expect(refreshed.items[0]?.qty).toBe(2);

    // updateQty above stockQuantity clamps to 2
    refreshed.updateQty(10, 99);
    refreshed = await mountCartProvider();
    expect(refreshed.items[0]?.qty).toBe(2);

    // Out-of-stock item is ignored
    refreshed.addItem(
      {
        productId: 11,
        slug: "sold-out-set",
        title: "Sold Out Set",
        salePrice: 900,
        imageUrl: null,
        stockQuantity: 0,
      },
      1,
    );
    refreshed = await mountCartProvider();
    expect(refreshed.items).toHaveLength(1);
  });
});
