"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import Image from "next/image";

export interface UpiQrCardProps {
  qrDataUrl: string;
  upiId: string;
  payeeName: string;
  totalPayable: number; // integer rupees
  orderNumber: string;
}

function formatINR(amountRupees: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amountRupees);
}

export function UpiQrCard({
  qrDataUrl,
  upiId,
  payeeName,
  totalPayable,
  orderNumber,
}: UpiQrCardProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopyUpiId() {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be blocked in non-HTTPS contexts
    }
  }

  return (
    <div className="rounded-xl border border-emerald-900/15 bg-white p-5 shadow-sm">
      <div className="mb-4 text-center">
        <p className="text-xs font-medium uppercase tracking-wide text-emerald-800">
          Scan &amp; Pay via UPI
        </p>
        <p className="mt-1 text-3xl font-bold text-emerald-950">
          {formatINR(totalPayable)}
        </p>
        <p className="mt-0.5 text-xs text-neutral-500">
          Paying to{" "}
          <span className="font-medium text-neutral-800">{payeeName}</span>
        </p>
      </div>

      {/* Plain <img> QR code (intentionally not wrapped in a link) */}
      <div className="mx-auto flex w-fit items-center justify-center rounded-lg border border-neutral-200 bg-white p-3">
        <Image
          src={qrDataUrl}
          alt={`UPI payment QR code for order ${orderNumber}`}
          width={240}
          height={240}
          className="h-60 w-60 object-contain"
        />
      </div>

      {/* Copyable UPI ID row */}
      <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-emerald-900/15 bg-emerald-50/50 px-3 py-2.5">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-800">
            UPI ID
          </p>
          <p className="truncate font-mono text-sm font-medium text-emerald-950">
            {upiId}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyUpiId}
          className="flex shrink-0 items-center gap-1.5 rounded-md border border-emerald-900/20 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-100"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-700" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </>
          )}
        </button>
      </div>

      {/* Order number note */}
      <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
        Include <span className="font-mono font-semibold">{orderNumber}</span>{" "}
        in your UPI payment note so we can verify your payment faster.
      </div>
    </div>
  );
}
