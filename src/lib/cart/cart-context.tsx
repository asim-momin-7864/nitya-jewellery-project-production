"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export interface CartItem {
  productId: number;
  slug: string;
  title: string;
  salePrice: number; // integer rupees
  imageUrl: string | null;
  stockQuantity: number;
  qty: number;
}

interface CartContextValue {
  items: CartItem[];
  isHydrated: boolean;
  isOpen: boolean;
  totalItems: number;
  subtotal: number;
  openCart: () => void;
  closeCart: () => void;
  addItem: (item: Omit<CartItem, "qty">, qty?: number) => void;
  updateQty: (productId: number, qty: number) => void;
  removeItem: (productId: number) => void;
  clearCart: () => void;
}

const CART_STORAGE_KEY = "nitya_jewellery_cart_v1";
const EMPTY_CART: CartItem[] = [];

// Cached snapshot so getSnapshot returns the same reference when storage hasn't changed
let cachedRaw: string | null = null;
let cachedItems: CartItem[] = EMPTY_CART;

const listeners = new Set<() => void>();

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(callback: () => void) {
  listeners.add(callback);

  function handleStorage(event: StorageEvent) {
    if (event.key === CART_STORAGE_KEY || event.key === null) {
      callback();
    }
  }

  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", handleStorage);
  };
}

function getSnapshot(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedItems;
    }

    cachedRaw = raw;
    if (!raw) {
      cachedItems = EMPTY_CART;
      return cachedItems;
    }

    const parsed = JSON.parse(raw);
    cachedItems = Array.isArray(parsed) ? parsed : EMPTY_CART;
    return cachedItems;
  } catch {
    return EMPTY_CART;
  }
}

function getServerSnapshot(): CartItem[] {
  return EMPTY_CART;
}

function writeCart(nextItems: CartItem[]) {
  try {
    const serialized = JSON.stringify(nextItems);
    window.localStorage.setItem(CART_STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedItems = nextItems;
  } catch {
    // Ignore storage quota errors
  }
  emitChange();
}

const subscribeNoop = () => () => {};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const isHydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const [isOpen, setIsOpen] = useState(false);

  function openCart() {
    setIsOpen(true);
  }

  function closeCart() {
    setIsOpen(false);
  }

  function addItem(incoming: Omit<CartItem, "qty">, qty = 1) {
    if (incoming.stockQuantity <= 0) {
      return;
    }

    const current = getSnapshot();
    const existing = current.find(
      (item) => item.productId === incoming.productId,
    );

    const nextItems = existing
      ? current.map((item) =>
          item.productId === incoming.productId
            ? {
                ...item,
                title: incoming.title,
                salePrice: incoming.salePrice,
                imageUrl: incoming.imageUrl,
                stockQuantity: incoming.stockQuantity,
                qty: Math.min(existing.qty + qty, incoming.stockQuantity),
              }
            : item,
        )
      : [
          ...current,
          {
            ...incoming,
            qty: Math.min(Math.max(qty, 1), incoming.stockQuantity),
          },
        ];

    writeCart(nextItems);
  }

  function updateQty(productId: number, qty: number) {
    const current = getSnapshot();
    const nextItems =
      qty <= 0
        ? current.filter((item) => item.productId !== productId)
        : current.map((item) =>
            item.productId === productId
              ? { ...item, qty: Math.min(qty, item.stockQuantity) }
              : item,
          );

    writeCart(nextItems);
  }

  function removeItem(productId: number) {
    const nextItems = getSnapshot().filter(
      (item) => item.productId !== productId,
    );
    writeCart(nextItems);
  }

  function clearCart() {
    writeCart([]);
  }

  const totalItems = useMemo(
    () => items.reduce((sum, item) => sum + item.qty, 0),
    [items],
  );

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.salePrice * item.qty, 0),
    [items],
  );

  const value: CartContextValue = {
    items,
    isHydrated,
    isOpen,
    totalItems,
    subtotal,
    openCart,
    closeCart,
    addItem,
    updateQty,
    removeItem,
    clearCart,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used inside a <CartProvider>.");
  }
  return context;
}
