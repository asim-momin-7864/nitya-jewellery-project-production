"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Upload } from "lucide-react";
import { submitUpiProofAction } from "@/actions/orders";

export interface UtrSubmitFormProps {
  trackingToken: string;
  orderNumber: string;
  orderStatus: string;
  existingUtr?: string | null;
  adminNote?: string | null;
}

export function UtrSubmitForm({
  trackingToken,
  orderNumber,
  orderStatus,
  existingUtr,
  adminNote,
}: UtrSubmitFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [upiUtr, setUpiUtr] = useState(
    orderStatus === "PAYMENT_REJECTED" ? "" : (existingUtr ?? ""),
  );
  const [paymentScreenshotKey, setPaymentScreenshotKey] = useState("");
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Record<string, string[] | undefined>
  >({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      setSelectedFileName(null);
      setPaymentScreenshotKey("");
      return;
    }

    setSelectedFileName(file.name);
    // Optional: once your private R2 presigned upload route is wired,
    // upload `file` there and set `paymentScreenshotKey` to the returned object key.
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setSuccessMessage(null);

    const cleanedUtr = upiUtr.replace(/\D/g, "").slice(0, 12);

    if (cleanedUtr.length !== 12) {
      setError("Please enter the exact 12-digit UPI UTR / Reference number.");
      return;
    }

    startTransition(async () => {
      const result = await submitUpiProofAction(trackingToken, {
        upiUtr: cleanedUtr,
        paymentScreenshotKey: paymentScreenshotKey.trim() || null,
      });

      if (!result.ok) {
        setError(result.error);
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        return;
      }

      setSuccessMessage(
        `Payment proof submitted for ${result.orderNumber}. We will verify it shortly.`,
      );
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border border-emerald-900/15 bg-white p-5 shadow-sm"
    >
      <div>
        <h3 className="text-base font-semibold text-emerald-950">
          {orderStatus === "PAYMENT_REJECTED"
            ? "Resubmit Payment Proof"
            : "Submit 12-Digit UPI UTR"}
        </h3>
        <p className="mt-1 text-xs text-neutral-600">
          After paying in GPay, PhonePe, or Paytm, copy the 12-digit{" "}
          <span className="font-medium text-neutral-800">
            UTR / UPI Ref No.
          </span>{" "}
          from your payment receipt and enter it below.
        </p>
      </div>

      {orderStatus === "PAYMENT_REJECTED" && adminNote && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <span className="font-semibold">Previous verification note:</span>{" "}
            {adminNote}
          </p>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {successMessage && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{successMessage}</p>
        </div>
      )}

      {/* 12-digit UTR input */}
      <div>
        <label
          htmlFor="upiUtr"
          className="mb-1 block text-sm font-medium text-neutral-800"
        >
          12-Digit UTR Number
        </label>
        <input
          id="upiUtr"
          name="upiUtr"
          type="text"
          inputMode="numeric"
          maxLength={12}
          required
          value={upiUtr}
          onChange={(e) =>
            setUpiUtr(e.target.value.replace(/\D/g, "").slice(0, 12))
          }
          placeholder="e.g. 436123456789"
          className="w-full rounded-md border border-neutral-300 px-3 py-2 font-mono text-sm tracking-wider text-neutral-900 focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700"
        />
        <p className="mt-1 text-[11px] text-neutral-500">
          {upiUtr.length}/12 digits entered for order{" "}
          <span className="font-mono font-medium">{orderNumber}</span>
        </p>
        {fieldErrors.upiUtr?.[0] && (
          <p className="mt-1 text-xs text-red-600">{fieldErrors.upiUtr[0]}</p>
        )}
      </div>

      {/* Optional screenshot upload (ready for private R2 presigned upload) */}
      <div>
        <label
          htmlFor="paymentScreenshot"
          className="mb-1 block text-sm font-medium text-neutral-800"
        >
          Payment Screenshot{" "}
          <span className="text-neutral-400">(optional)</span>
        </label>
        <label
          htmlFor="paymentScreenshot"
          className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-emerald-900/30 bg-emerald-50/40 px-4 py-3 text-xs font-medium text-emerald-900 hover:bg-emerald-50"
        >
          <Upload className="h-4 w-4" />
          <span>
            {selectedFileName
              ? `Selected: ${selectedFileName}`
              : "Attach UPI screenshot (or send on WhatsApp below)"}
          </span>
          <input
            id="paymentScreenshot"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>
      </div>

      <button
        type="submit"
        disabled={isPending || upiUtr.length !== 12}
        className="w-full rounded-md bg-emerald-950 px-5 py-2.5 text-sm font-semibold text-amber-300 hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? "Submitting Proof..." : "Submit Payment Proof"}
      </button>
    </form>
  );
}
