import { OrderLookupClient } from "@/components/custome/storefront/order-lookup-client";

export default function TrackLookupPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-emerald-950 sm:text-3xl">
          Track Your Order
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
          Check your payment verification status, delivery progress, or pick up
          a recent order from this device.
        </p>
      </div>

      <OrderLookupClient />
    </main>
  );
}
