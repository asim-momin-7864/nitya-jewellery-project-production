"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Package, Search } from "lucide-react";
import { lookupOrderAction } from "@/actions/orders";

const MY_ORDERS_STORAGE_KEY = "nitya_jewellery_my_orders_v1";

interface SavedOrderEntry {
  trackingToken: string;
  orderNumber: string;
  createdAt: string;
}

const EMPTY_ORDERS: SavedOrderEntry[] = [];
let cachedRaw: string | null = null;
let cachedOrders: SavedOrderEntry[] = EMPTY_ORDERS;

function subscribeMyOrders(callback: () => void) {
  function handleStorage(event: StorageEvent) {
    if (event.key === MY_ORDERS_STORAGE_KEY || event.key === null) {
      callback();
    }
  }

  window.addEventListener("storage", handleStorage);
  return () => window.removeEventListener("storage", handleStorage);
}

function getMyOrdersSnapshot(): SavedOrderEntry[] {
  try {
    const raw = window.localStorage.getItem(MY_ORDERS_STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedOrders;
    }

    cachedRaw = raw;
    if (!raw) {
      cachedOrders = EMPTY_ORDERS;
      return cachedOrders;
    }

    const parsed = JSON.parse(raw);
    cachedOrders = Array.isArray(parsed) ? parsed : EMPTY_ORDERS;
    return cachedOrders;
  } catch {
    return EMPTY_ORDERS;
  }
}

function getServerOrdersSnapshot(): SavedOrderEntry[] {
  return EMPTY_ORDERS;
}

const subscribeNoop = () => () => {};

export function OrderLookupClient() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const savedOrders = useSyncExternalStore(
    subscribeMyOrders,
    getMyOrdersSnapshot,
    getServerOrdersSnapshot,
  );
  const isHydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await lookupOrderAction({
        orderNumber: orderNumber.trim(),
        phone: phone.trim(),
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      router.push(`/track/${result.trackingToken}`);
    });
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Left: Lost-link lookup form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-emerald-900/15 bg-white p-6 shadow-sm lg:col-span-6"
      >
        <div className="flex items-center gap-2 border-b border-neutral-200 pb-3">
          <Search className="h-5 w-5 text-emerald-900" />
          <h2 className="text-lg font-semibold text-emerald-950">
            Find Your Order
          </h2>
        </div>

        <p className="text-xs text-neutral-600">
          Lost your tracking link? Enter your order number and the 10-digit
          mobile number used at checkout.
        </p>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        <div>
          <label
            htmlFor="orderNumber"
            className="mb-1 block text-sm font-medium text-neutral-800"
          >
            Order Number
          </label>
          <input
            id="orderNumber"
            name="orderNumber"
            type="text"
            required
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
            placeholder="e.g. NJ-2026-482910"
            className="w-full rounded-md border border-neutral-300 px-3 py-2 font-mono text-sm uppercase text-neutral-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
          />
        </div>

        <div>
          <label
            htmlFor="lookupPhone"
            className="mb-1 block text-sm font-medium text-neutral-800"
          >
            Mobile Number
          </label>
          <input
            id="lookupPhone"
            name="phone"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            required
            value={phone}
            onChange={(e) =>
              setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
            }
            placeholder="10-digit mobile number"
            className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="w-full rounded-md bg-emerald-950 px-5 py-2.5 text-sm font-semibold text-amber-300 hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? "Searching..." : "Track Order"}
        </button>
      </form>

      {/* Right: Recent orders saved in this browser */}
      <div className="space-y-4 rounded-xl border border-emerald-900/15 bg-white p-6 shadow-sm lg:col-span-6">
        <div className="flex items-center gap-2 border-b border-neutral-200 pb-3">
          <Package className="h-5 w-5 text-emerald-900" />
          <h2 className="text-lg font-semibold text-emerald-950">
            My Recent Orders
          </h2>
        </div>

        {!isHydrated ? (
          <p className="text-sm text-neutral-500">Loading recent orders...</p>
        ) : savedOrders.length === 0 ? (
          <div className="rounded-lg border border-dashed border-neutral-200 bg-neutral-50 p-6 text-center">
            <p className="text-sm text-neutral-600">
              No recent orders saved on this device yet.
            </p>
            <p className="mt-1 text-xs text-neutral-500">
              Orders placed in this browser automatically appear here, or you
              can use the form on the left.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {savedOrders.map((entry) => (
              <li key={entry.trackingToken} className="py-3">
                <Link
                  href={`/track/${entry.trackingToken}`}
                  className="group flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-emerald-50"
                >
                  <div>
                    <p className="font-mono text-sm font-semibold text-emerald-950">
                      {entry.orderNumber}
                    </p>
                    <p className="text-xs text-neutral-500">
                      Placed{" "}
                      {new Intl.DateTimeFormat("en-IN", {
                        dateStyle: "medium",
                      }).format(new Date(entry.createdAt))}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 group-hover:underline">
                    View
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
