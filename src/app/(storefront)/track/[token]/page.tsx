import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MessageCircle,
  Package,
  Truck,
  XCircle,
} from "lucide-react";
import { db } from "@/db";
import { storeSettingsTable } from "@/db/schema";

import { generateUpiQrDataUrl } from "@/lib/upi/qr";
import { getOrderByToken } from "@/db/orders";
import { UpiQrCard } from "@/components/custome/storefront/upi-qr-card";
import { UtrSubmitForm } from "@/components/custome/storefront/utr-submit-form";

function formatINR(amountRupees: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amountRupees);
}

const SALE_TIMELINE_STEPS = [
  { key: "AWAITING_PAYMENT", label: "Order Placed" },
  { key: "UTR_SUBMITTED", label: "UTR Submitted" },
  { key: "PAYMENT_VERIFIED", label: "Payment Verified" },
  { key: "SHIPPED", label: "Shipped" },
  { key: "DELIVERED", label: "Delivered" },
] as const;

function getStepIndex(status: string): number {
  if (status === "PAYMENT_REJECTED") return 0;
  const idx = SALE_TIMELINE_STEPS.findIndex((step) => step.key === status);
  return idx === -1 ? 0 : idx;
}

function getStatusBadge(status: string) {
  switch (status) {
    case "AWAITING_PAYMENT":
      return {
        label: "Awaiting Payment",
        className: "bg-amber-100 text-amber-900 border-amber-200",
        Icon: Clock,
      };
    case "UTR_SUBMITTED":
      return {
        label: "Payment Under Verification",
        className: "bg-blue-100 text-blue-900 border-blue-200",
        Icon: Clock,
      };
    case "PAYMENT_REJECTED":
      return {
        label: "Payment Rejected — Resubmit UTR",
        className: "bg-red-100 text-red-900 border-red-200",
        Icon: AlertCircle,
      };
    case "PAYMENT_VERIFIED":
      return {
        label: "Payment Verified",
        className: "bg-emerald-100 text-emerald-900 border-emerald-200",
        Icon: CheckCircle2,
      };
    case "SHIPPED":
      return {
        label: "Shipped",
        className: "bg-emerald-100 text-emerald-900 border-emerald-200",
        Icon: Truck,
      };
    case "DELIVERED":
      return {
        label: "Delivered",
        className: "bg-emerald-950 text-amber-300 border-emerald-950",
        Icon: Package,
      };
    case "CANCELLED":
      return {
        label: "Cancelled",
        className: "bg-neutral-200 text-neutral-800 border-neutral-300",
        Icon: XCircle,
      };
    default:
      return {
        label: status.replaceAll("_", " "),
        className: "bg-neutral-100 text-neutral-800 border-neutral-200",
        Icon: Clock,
      };
  }
}

async function TrackOrderContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ token: string }>;
}) {
  const { token } = await paramsPromise;

  const order = await getOrderByToken(token);
  if (!order) {
    notFound();
  }

  const [settings] = await db
    .select({
      upiId: storeSettingsTable.shopUpiId,
      upiPayeeName: storeSettingsTable.upiPayeeName,
      whatsappNumber: storeSettingsTable.whatsappNumber,
    })
    .from(storeSettingsTable)
    .limit(1);

  const upiId = settings?.upiId ?? process.env.STORE_UPI_ID ?? "";
  const payeeName =
    settings?.upiPayeeName ?? process.env.STORE_NAME ?? "Nitya Jewellery";
  const rawWhatsapp =
    settings?.whatsappNumber ?? process.env.STORE_WHATSAPP_NUMBER ?? "";
  const cleanWhatsapp = rawWhatsapp.replace(/\D/g, "");

  const needsPayment =
    order.orderStatus === "AWAITING_PAYMENT" ||
    order.orderStatus === "PAYMENT_REJECTED";

  // Generate Dynamic UPI QR on the server only while payment is pending/rejected
  const qrDataUrl =
    needsPayment && upiId
      ? await generateUpiQrDataUrl({
          upiId,
          payeeName,
          amountRupees: order.totalPayable,
          orderNumber: order.humanReadableOrderNumber,
        })
      : null;

  const whatsappMessage = encodeURIComponent(
    `Hi ${payeeName}, I have paid ${formatINR(order.totalPayable)} for order ${order.humanReadableOrderNumber}. Sharing my payment screenshot here.`,
  );
  const whatsappUrl = cleanWhatsapp
    ? `https://wa.me/${cleanWhatsapp}?text=${whatsappMessage}`
    : null;

  const badge = getStatusBadge(order.orderStatus);
  const BadgeIcon = badge.Icon;
  const activeStepIndex = getStepIndex(order.orderStatus);
  const isCancelled = order.orderStatus === "CANCELLED";

  return (
    <div className="space-y-8">
      {/* Header card */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-emerald-900/15 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-emerald-800">
            Order Tracker
          </p>
          <h1 className="mt-0.5 font-mono text-2xl font-bold text-emerald-950">
            {order.humanReadableOrderNumber}
          </h1>
          <p className="mt-1 text-xs text-neutral-500">
            Placed on{" "}
            {new Intl.DateTimeFormat("en-IN", {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(order.createdAt)}
          </p>
        </div>

        <span
          className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${badge.className}`}
        >
          <BadgeIcon className="h-3.5 w-3.5" />
          {badge.label}
        </span>
      </div>

      {/* Visual order status timeline */}
      <div className="rounded-xl border border-emerald-900/15 bg-white p-6 shadow-sm">
        <h2 className="mb-5 text-sm font-semibold text-emerald-950">
          Order Progress
        </h2>

        {isCancelled ? (
          <div className="flex items-start gap-2 rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-700">
            <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-neutral-500" />
            <div>
              <p className="font-semibold text-neutral-900">
                This order has been cancelled.
              </p>
              {order.adminNote && (
                <p className="mt-1 text-xs text-neutral-600">
                  Note: {order.adminNote}
                </p>
              )}
            </div>
          </div>
        ) : (
          <ol className="grid gap-4 sm:grid-cols-5">
            {SALE_TIMELINE_STEPS.map((step, index) => {
              const isCompleted = index < activeStepIndex;
              const isCurrent = index === activeStepIndex;

              return (
                <li
                  key={step.key}
                  className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-2"
                >
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      isCompleted
                        ? "bg-emerald-700 text-white"
                        : isCurrent
                          ? "bg-emerald-950 text-amber-300 ring-4 ring-emerald-100"
                          : "bg-neutral-200 text-neutral-500"
                    }`}
                  >
                    {isCompleted ? "✓" : index + 1}
                  </div>
                  <p
                    className={`text-xs font-medium ${
                      isCompleted || isCurrent
                        ? "text-emerald-950"
                        : "text-neutral-400"
                    }`}
                  >
                    {step.label}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Main content grid */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Payment QR + UTR form (when pending/rejected) */}
        <div className="space-y-6 lg:col-span-6">
          {needsPayment ? (
            <>
              {qrDataUrl ? (
                <UpiQrCard
                  qrDataUrl={qrDataUrl}
                  upiId={upiId}
                  payeeName={payeeName}
                  totalPayable={order.totalPayable}
                  orderNumber={order.humanReadableOrderNumber}
                />
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
                  UPI ID is not configured yet. Please contact the store on
                  WhatsApp to complete payment.
                </div>
              )}

              <UtrSubmitForm
                trackingToken={order.trackingToken}
                orderNumber={order.humanReadableOrderNumber}
                orderStatus={order.orderStatus}
                existingUtr={order.upiUtr}
                adminNote={order.adminNote}
              />

              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-md border border-emerald-700 bg-emerald-50 px-5 py-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
                >
                  <MessageCircle className="h-4 w-4" />
                  Send Screenshot on WhatsApp
                </a>
              )}
            </>
          ) : (
            <div className="space-y-4 rounded-xl border border-emerald-900/15 bg-white p-6 shadow-sm">
              <h2 className="text-base font-semibold text-emerald-950">
                Payment Details
              </h2>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-neutral-600">Status</span>
                  <span className="font-medium text-emerald-950">
                    {badge.label}
                  </span>
                </div>
                {order.upiUtr && (
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Submitted UTR</span>
                    <span className="font-mono font-medium text-neutral-900">
                      {order.upiUtr}
                    </span>
                  </div>
                )}
                {order.adminNote && (
                  <div className="rounded-lg bg-neutral-50 p-3 text-xs text-neutral-700">
                    <span className="font-semibold">Store Note:</span>{" "}
                    {order.adminNote}
                  </div>
                )}
              </div>

              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-emerald-700 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
                >
                  <MessageCircle className="h-4 w-4" />
                  Need Help? Message on WhatsApp
                </a>
              )}
            </div>
          )}
        </div>

        {/* Right: Items & delivery summary */}
        <div className="space-y-6 lg:col-span-6">
          <div className="rounded-xl border border-emerald-900/15 bg-white p-6 shadow-sm">
            <h2 className="border-b border-neutral-200 pb-3 text-base font-semibold text-emerald-950">
              Order Summary
            </h2>

            <ul className="divide-y divide-neutral-100">
              {order.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-neutral-900">
                      {item.productNameSnapshot}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {formatINR(item.productUnitPrice)} × {item.quantity}
                    </p>
                  </div>
                  <p className="shrink-0 font-medium text-neutral-900">
                    {formatINR(item.lineTotal)}
                  </p>
                </li>
              ))}
            </ul>

            <div className="space-y-2 border-t border-neutral-200 pt-4 text-sm">
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal</span>
                <span>{formatINR(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>Shipping</span>
                <span>{formatINR(order.shippingFee)}</span>
              </div>
              <div className="flex justify-between border-t border-neutral-200 pt-3 text-base font-bold text-emerald-950">
                <span>Total Payable</span>
                <span>{formatINR(order.totalPayable)}</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-900/15 bg-white p-6 shadow-sm">
            <h2 className="mb-3 text-base font-semibold text-emerald-950">
              Delivery Address
            </h2>
            <p className="text-sm font-medium text-neutral-900">
              {order.customer.fullName}
            </p>
            <p className="mt-1 whitespace-pre-line text-sm text-neutral-600">
              {order.customer.latestAddress}
            </p>
            <p className="mt-1 text-sm text-neutral-600">
              Pincode: {order.customer.latestPincode}
            </p>
          </div>

          <div className="text-center">
            <Link
              href="/catalog"
              className="text-sm font-medium text-emerald-800 hover:underline"
            >
              ← Continue browsing jewellery
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function TrackOrderSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-24 animate-pulse rounded-xl border border-emerald-900/15 bg-white/70" />
      <div className="h-28 animate-pulse rounded-xl border border-emerald-900/15 bg-white/70" />
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="h-96 animate-pulse rounded-xl border border-emerald-900/15 bg-white/70 lg:col-span-6" />
        <div className="h-72 animate-pulse rounded-xl border border-emerald-900/15 bg-white/70 lg:col-span-6" />
      </div>
    </div>
  );
}

export default function TrackOrderPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      <Suspense fallback={<TrackOrderSkeleton />}>
        <TrackOrderContent paramsPromise={params} />
      </Suspense>
    </main>
  );
}
