import { Suspense } from "react";
import { db } from "@/db";
import { storeSettingsTable } from "@/db/schema";
import { CheckoutForm } from "@/components/custome/storefront/checkout-form";

async function CheckoutContent() {
  const [settings] = await db
    .select({
      puneShippingFee: storeSettingsTable.puneShippingFee,
      outsidePuneShippingFee: storeSettingsTable.outsidePuneShippingFee,
      ordersPaused: storeSettingsTable.ordersPaused,
    })
    .from(storeSettingsTable)
    .limit(1);

  const puneShippingFee = settings?.puneShippingFee ?? 0;
  const outsidePuneShippingFee = settings?.outsidePuneShippingFee ?? 0;
  const ordersPaused = settings?.ordersPaused ?? false;

  return (
    <CheckoutForm
      puneShippingFee={puneShippingFee}
      outsidePuneShippingFee={outsidePuneShippingFee}
      ordersPaused={ordersPaused}
    />
  );
}

function CheckoutSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <div className="h-96 animate-pulse rounded-xl border border-emerald-900/15 bg-white/70 lg:col-span-7" />
      <div className="h-64 animate-pulse rounded-xl border border-emerald-900/15 bg-white/70 lg:col-span-5" />
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-emerald-950 sm:text-3xl">
          Checkout
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
          Enter your delivery details to place your order and generate your UPI
          payment QR code.
        </p>
      </div>

      <Suspense fallback={<CheckoutSkeleton />}>
        <CheckoutContent />
      </Suspense>
    </main>
  );
}
