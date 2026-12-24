"use client";

import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { useCart } from "@/lib/cart/cart-context";
import Image from "next/image";

function formatINR(amountRupees: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amountRupees);
}

export function CartDrawer() {
  const {
    items,
    isHydrated,
    isOpen,
    totalItems,
    subtotal,
    closeCart,
    updateQty,
    removeItem,
  } = useCart();

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart"
    >
      {/* Backdrop */}
      <button
        type="button"
        onClick={closeCart}
        aria-label="Close cart"
        className="fixed inset-0 bg-black/50 transition-opacity"
      />

      {/* Drawer panel */}
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-neutral-800" />
            <h2 className="text-lg font-semibold text-neutral-900">
              Your Cart ({isHydrated ? totalItems : 0})
            </h2>
          </div>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Close cart drawer"
            className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Cart items */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!isHydrated ? (
            <p className="text-sm text-neutral-500">Loading your cart...</p>
          ) : items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <ShoppingBag className="mb-3 h-10 w-10 text-neutral-300" />
              <p className="text-sm font-medium text-neutral-700">
                Your cart is empty.
              </p>
              <Link
                href="/catalog"
                onClick={closeCart}
                className="mt-4 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
              >
                Browse Jewellery
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-neutral-200">
              {items.map((item) => {
                const lineTotal = item.salePrice * item.qty;
                const atMaxStock = item.qty >= item.stockQuantity;

                return (
                  <li key={item.productId} className="flex gap-4 py-4">
                    {/* Thumbnail */}
                    <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-md border border-neutral-200 bg-neutral-50">
                      {item.imageUrl ? (
                        <Image
                          src={item.imageUrl}
                          alt={item.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-neutral-400">
                          No image
                        </div>
                      )}
                    </div>

                    {/* Details & controls */}
                    <div className="flex flex-1 flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/product/${item.slug}`}
                          onClick={closeCart}
                          className="text-sm font-medium text-neutral-900 hover:underline"
                        >
                          {item.title}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeItem(item.productId)}
                          aria-label={`Remove ${item.title}`}
                          className="rounded p-1 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-2 flex items-center justify-between">
                        {/* Quantity stepper */}
                        <div className="flex items-center rounded-md border border-neutral-300">
                          <button
                            type="button"
                            onClick={() =>
                              updateQty(item.productId, item.qty - 1)
                            }
                            aria-label={`Decrease quantity of ${item.title}`}
                            className="px-2 py-1 text-neutral-700 hover:bg-neutral-100"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[2rem] text-center text-sm font-medium text-neutral-900">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateQty(item.productId, item.qty + 1)
                            }
                            disabled={atMaxStock}
                            aria-label={`Increase quantity of ${item.title}`}
                            className="px-2 py-1 text-neutral-700 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <p className="text-sm font-semibold text-neutral-900">
                          {formatINR(lineTotal)}
                        </p>
                      </div>

                      {atMaxStock && (
                        <p className="mt-1 text-xs text-amber-700">
                          Max available stock reached ({item.stockQuantity}).
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        {isHydrated && items.length > 0 && (
          <div className="border-t border-neutral-200 bg-neutral-50 px-5 py-4">
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="text-neutral-600">Subtotal</span>
              <span className="text-base font-semibold text-neutral-900">
                {formatINR(subtotal)}
              </span>
            </div>
            <p className="mb-4 text-xs text-neutral-500">
              Shipping fee is calculated at checkout from your pincode.
            </p>
            <Link
              href="/checkout"
              onClick={closeCart}
              className="block w-full rounded-md bg-neutral-900 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-neutral-800"
            >
              Proceed to Checkout
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}
