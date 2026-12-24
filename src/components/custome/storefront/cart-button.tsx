"use client";

import { ShoppingBag } from "lucide-react";
import { useCart } from "@/lib/cart/cart-context";

export function CartButton() {
  const { totalItems, isHydrated, openCart } = useCart();

  return (
    <button
      type="button"
      onClick={openCart}
      aria-label={`Open cart (${isHydrated ? totalItems : 0} items)`}
      className="relative inline-flex items-center gap-2 rounded-md border border-emerald-900/20 bg-white px-3 py-2 text-sm font-medium text-emerald-950 hover:bg-emerald-50"
    >
      <ShoppingBag className="h-4 w-4" />
      <span className="hidden sm:inline">Cart</span>

      {isHydrated && totalItems > 0 && (
        <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-emerald-950 px-1.5 text-[11px] font-bold text-amber-300">
          {totalItems > 99 ? "99+" : totalItems}
        </span>
      )}
    </button>
  );
}
