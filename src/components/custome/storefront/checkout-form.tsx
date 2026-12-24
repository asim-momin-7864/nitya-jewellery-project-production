"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, ShoppingBag } from "lucide-react";
import { placeSaleOrderAction } from "@/actions/orders";
import { useCart } from "@/lib/cart/cart-context";
import {
  calculateOrderTotals,
  calculateShippingFee,
} from "@/lib/domain/pricing";

export interface CheckoutFormProps {
  puneShippingFee: number;
  outsidePuneShippingFee: number;
  ordersPaused: boolean;
}

const MY_ORDERS_STORAGE_KEY = "nitya_jewellery_my_orders_v1";

interface SavedOrderEntry {
  trackingToken: string;
  orderNumber: string;
  createdAt: string;
}

function formatINR(amountRupees: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amountRupees);
}

function saveToMyOrders(trackingToken: string, orderNumber: string) {
  try {
    const raw = window.localStorage.getItem(MY_ORDERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const existing: SavedOrderEntry[] = Array.isArray(parsed) ? parsed : [];

    const filtered = existing.filter(
      (entry) => entry.trackingToken !== trackingToken,
    );

    const next: SavedOrderEntry[] = [
      {
        trackingToken,
        orderNumber,
        createdAt: new Date().toISOString(),
      },
      ...filtered,
    ].slice(0, 20); // keep the 20 most recent orders

    window.localStorage.setItem(MY_ORDERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function CheckoutForm({
  puneShippingFee,
  outsidePuneShippingFee,
  ordersPaused,
}: CheckoutFormProps) {
  const router = useRouter();
  const { items, isHydrated, subtotal, clearCart } = useCart();
  const [isPending, startTransition] = useTransition();

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [pincode, setPincode] = useState("");
  const [notes, setNotes] = useState("");

  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Record<string, string[] | undefined>
  >({});

  // Live shipping fee preview once a 6-digit pincode is typed
  const cleanPincode = pincode.trim();
  const hasValidPincodePreview = /^\d{6}$/.test(cleanPincode);
  const isPunePincode =
    cleanPincode.startsWith("411") || cleanPincode.startsWith("412");

  const previewShippingFee = hasValidPincodePreview
    ? calculateShippingFee(cleanPincode, {
        puneShippingFee,
        outsidePuneShippingFee,
      })
    : null;

  const previewTotals =
    previewShippingFee !== null
      ? calculateOrderTotals(
          items.map((item) => ({
            unitPrice: item.salePrice,
            qty: item.qty,
          })),
          previewShippingFee,
        )
      : null;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    if (items.length === 0) {
      setFormError("Your cart is empty.");
      return;
    }

    startTransition(async () => {
      const result = await placeSaleOrderAction({
        customerName: customerName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        pincode: cleanPincode,
        notes: notes.trim() ? notes.trim() : null,
        items: items.map((item) => ({
          productId: item.productId,
          qty: item.qty,
        })),
      });

      if (!result.ok) {
        setFormError(result.error);
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        return;
      }

      // Persist minimal lookup info in "My Orders", clear cart, and redirect
      saveToMyOrders(result.trackingToken, result.orderNumber);
      clearCart();
      router.push(`/track/${result.trackingToken}`);
    });
  }

  if (!isHydrated) {
    return (
      <div className="rounded-xl border border-emerald-900/15 bg-white p-8 text-center text-sm text-neutral-600">
        Loading your cart...
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-emerald-900/15 bg-white p-8 text-center shadow-sm">
        <ShoppingBag className="mx-auto mb-3 h-10 w-10 text-neutral-300" />
        <h2 className="text-lg font-semibold text-emerald-950">
          Your cart is empty
        </h2>
        <p className="mt-1 text-sm text-neutral-600">
          Add jewellery pieces to your cart before checking out.
        </p>
        <Link
          href="/catalog"
          className="mt-5 inline-flex items-center justify-center rounded-md bg-emerald-950 px-5 py-2.5 text-sm font-semibold text-amber-300 hover:bg-emerald-900"
        >
          Browse Catalog
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-8 lg:grid-cols-12">
      {/* Left: Customer shipping form */}
      <div className="space-y-5 rounded-xl border border-emerald-900/15 bg-white p-6 shadow-sm lg:col-span-7">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
          <h2 className="text-lg font-semibold text-emerald-950">
            Delivery Details
          </h2>
          <Link
            href="/catalog"
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Continue Shopping
          </Link>
        </div>

        {ordersPaused && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Orders are temporarily paused by the store. Please check back
              shortly.
            </p>
          </div>
        )}

        {formError && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{formError}</p>
          </div>
        )}

        <div className="space-y-4">
          {/* Full Name */}
          <div>
            <label
              htmlFor="customerName"
              className="mb-1 block text-sm font-medium text-neutral-800"
            >
              Full Name
            </label>
            <input
              id="customerName"
              name="customerName"
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Priya Kulkarni"
              className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
            />
            {fieldErrors.customerName?.[0] && (
              <p className="mt-1 text-xs text-red-600">
                {fieldErrors.customerName[0]}
              </p>
            )}
          </div>

          {/* Phone */}
          <div>
            <label
              htmlFor="phone"
              className="mb-1 block text-sm font-medium text-neutral-800"
            >
              Mobile Number
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit Indian mobile number"
              className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
            />
            {fieldErrors.phone?.[0] && (
              <p className="mt-1 text-xs text-red-600">
                {fieldErrors.phone[0]}
              </p>
            )}
          </div>

          {/* Address */}
          <div>
            <label
              htmlFor="address"
              className="mb-1 block text-sm font-medium text-neutral-800"
            >
              Full Delivery Address
            </label>
            <textarea
              id="address"
              name="address"
              rows={3}
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Flat / House No., Society, Landmark, Area, City"
              className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
            />
            {fieldErrors.address?.[0] && (
              <p className="mt-1 text-xs text-red-600">
                {fieldErrors.address[0]}
              </p>
            )}
          </div>

          {/* Pincode */}
          <div>
            <label
              htmlFor="pincode"
              className="mb-1 block text-sm font-medium text-neutral-800"
            >
              Pincode
            </label>
            <input
              id="pincode"
              name="pincode"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={pincode}
              onChange={(e) =>
                setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder="e.g. 411044"
              className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
            />
            {hasValidPincodePreview && (
              <p className="mt-1 text-xs text-emerald-800">
                {isPunePincode
                  ? `Pune / PCMC delivery zone — ${formatINR(puneShippingFee)} shipping`
                  : `Outside Pune delivery zone — ${formatINR(outsidePuneShippingFee)} shipping`}
              </p>
            )}
            {fieldErrors.pincode?.[0] && (
              <p className="mt-1 text-xs text-red-600">
                {fieldErrors.pincode[0]}
              </p>
            )}
          </div>

          {/* Optional Order Note */}
          <div>
            <label
              htmlFor="notes"
              className="mb-1 block text-sm font-medium text-neutral-800"
            >
              Order Note <span className="text-neutral-400">(optional)</span>
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Gift wrap request or delivery preference"
              className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
            />
            {fieldErrors.notes?.[0] && (
              <p className="mt-1 text-xs text-red-600">
                {fieldErrors.notes[0]}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Right: Order summary + live shipping fee preview */}
      <div className="space-y-4 rounded-xl border border-emerald-900/15 bg-white p-6 shadow-sm lg:col-span-5 lg:self-start">
        <h2 className="border-b border-neutral-200 pb-3 text-lg font-semibold text-emerald-950">
          Order Summary
        </h2>

        <ul className="divide-y divide-neutral-100">
          {items.map((item) => (
            <li
              key={item.productId}
              className="flex items-start justify-between gap-3 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-neutral-900">
                  {item.title}
                </p>
                <p className="text-xs text-neutral-500">
                  {formatINR(item.salePrice)} × {item.qty}
                </p>
              </div>
              <p className="shrink-0 font-medium text-neutral-900">
                {formatINR(item.salePrice * item.qty)}
              </p>
            </li>
          ))}
        </ul>

        <div className="space-y-2 border-t border-neutral-200 pt-4 text-sm">
          <div className="flex items-center justify-between text-neutral-600">
            <span>Subtotal</span>
            <span>{formatINR(subtotal)}</span>
          </div>

          <div className="flex items-center justify-between text-neutral-600">
            <span>Shipping</span>
            <span>
              {previewShippingFee !== null
                ? formatINR(previewShippingFee)
                : "Enter pincode"}
            </span>
          </div>

          <div className="flex items-center justify-between border-t border-neutral-200 pt-3 text-base font-bold text-emerald-950">
            <span>Total Payable</span>
            <span>
              {previewTotals !== null
                ? formatINR(previewTotals.totalPayable)
                : `${formatINR(subtotal)} + shipping`}
            </span>
          </div>
        </div>

        <p className="text-xs text-neutral-500">
          Final prices and shipping are verified on the server. On the next
          screen, you will get your UPI QR code to complete payment.
        </p>

        <button
          type="submit"
          disabled={isPending || ordersPaused}
          className="w-full rounded-md bg-emerald-950 px-5 py-3 text-sm font-semibold text-amber-300 hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? "Placing Order..." : "Place Order & Pay via UPI"}
        </button>
      </div>
    </form>
  );
}
