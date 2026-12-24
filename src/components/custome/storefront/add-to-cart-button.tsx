"use client";

import { useRouter } from "next/navigation";
import { useCart, type CartItem } from "@/lib/cart/cart-context";

type AddToCartButtonProps = {
  product: Omit<CartItem, "qty">;
};

export function AddToCartButton({ product }: AddToCartButtonProps) {
  const router = useRouter();
  const { addItem, openCart } = useCart();

  const isOutOfStock = product.stockQuantity <= 0;

  function handleAddToCart() {
    addItem(product, 1);
    openCart();
  }

  function handleBuyNow() {
    addItem(product, 1);
    router.push("/checkout");
  }

  return (
    <div className="flex flex-col gap-2.5 sm:flex-row">
      <button
        type="button"
        onClick={handleAddToCart}
        disabled={isOutOfStock}
        className="flex-1 rounded-md border border-neutral-900 bg-white px-5 py-2.5 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isOutOfStock ? "Out of Stock" : "Add to Cart"}
      </button>

      <button
        type="button"
        onClick={handleBuyNow}
        disabled={isOutOfStock}
        className="flex-1 rounded-md bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Buy Now
      </button>
    </div>
  );
}
