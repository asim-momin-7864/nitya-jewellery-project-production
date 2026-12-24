"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import {
  saleCheckoutSchema,
  type SaleCheckoutInput,
} from "@/lib/validations/checkout";
import {
  createSaleOrderTx,
  lookupOrderByNumberAndPhone,
  TransitionSaleOrderMeta,
  transitionSaleOrderTx,
} from "@/db/orders";
import { eq } from "drizzle-orm";
import { withTransaction } from "@/db";
import { adminNotificationsTable, ordersTable } from "@/db/schema";
import { canTransitionOrder } from "@/lib/domain/state-machines";
import { utrSubmitSchema } from "@/lib/validations/checkout";
import type { SaleOrderStatus } from "@/lib/domain/state-machines";
import { requireShopAdmin } from "@/lib/auth/guards";

export type PlaceSaleOrderActionResult =
  | {
      ok: true;
      trackingToken: string;
      orderNumber: string;
      totalPayable: number;
    }
  | {
      ok: false;
      error: string;
      fieldErrors?: Record<string, string[] | undefined>;
    };

export async function placeSaleOrderAction(
  input: SaleCheckoutInput,
): Promise<PlaceSaleOrderActionResult> {
  const parsed = saleCheckoutSchema.safeParse(input);

  if (!parsed.success) {
    const tree = z.treeifyError(parsed.error);
    const fieldErrors: Record<string, string[] | undefined> = {};

    if (tree.properties) {
      for (const [key, value] of Object.entries(tree.properties)) {
        if (value && value.errors.length > 0) {
          fieldErrors[key] = value.errors;
        }
      }
    }

    return {
      ok: false,
      error: "Please check your delivery details and cart items.",
      fieldErrors,
    };
  }

  try {
    const order = await createSaleOrderTx(parsed.data);

    revalidatePath("/catalog");
    revalidatePath("/admin");

    return {
      ok: true,
      trackingToken: order.trackingToken,
      orderNumber: order.orderNumber,
      totalPayable: order.totalPayable,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to place your order right now. Please try again.";

    return {
      ok: false,
      error: message,
    };
  }
}

//
export type SubmitUpiProofInput = {
  upiUtr: string;
  paymentScreenshotKey?: string | null;
};

export type SubmitUpiProofActionResult =
  | {
      ok: true;
      orderNumber: string;
      orderStatus: "UTR_SUBMITTED";
    }
  | {
      ok: false;
      error: string;
      fieldErrors?: Record<string, string[] | undefined>;
    };

function getPgErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }

  const err = error as { code?: unknown; cause?: { code?: unknown } };

  if (typeof err.code === "string") {
    return err.code;
  }

  if (typeof err.cause?.code === "string") {
    return err.cause.code;
  }

  return undefined;
}

export async function submitUpiProofAction(
  token: string,
  input: SubmitUpiProofInput,
): Promise<SubmitUpiProofActionResult> {
  const normalizedToken = token.trim();

  if (!normalizedToken) {
    return {
      ok: false,
      error: "Invalid tracking link.",
    };
  }

  const parsed = utrSubmitSchema.safeParse(input);

  if (!parsed.success) {
    const tree = z.treeifyError(parsed.error);
    const fieldErrors: Record<string, string[] | undefined> = {};

    if (tree.properties) {
      for (const [key, value] of Object.entries(tree.properties)) {
        if (value && value.errors.length > 0) {
          fieldErrors[key] = value.errors;
        }
      }
    }

    return {
      ok: false,
      error: "Please enter a valid 12-digit UTR number.",
      fieldErrors,
    };
  }

  const nextUtr = parsed.data.upi_utr;
  const screenshotKey = parsed.data.paymentScreenshotKey ?? null;

  try {
    const updatedOrder = await withTransaction(async (tx) => {
      const [order] = await tx
        .select({
          id: ordersTable.id,
          humanReadableOrderNumber: ordersTable.humanReadableOrderNumber,
          orderType: ordersTable.orderType,
          orderStatus: ordersTable.orderStatus,
        })
        .from(ordersTable)
        .where(eq(ordersTable.trackingToken, normalizedToken))
        .for("update");

      if (!order) {
        throw new Error("Order not found for this tracking link.");
      }

      //. Ensure order is in a payable / resubmittable state
      const isResubmittable =
        order.orderStatus === "AWAITING_PAYMENT" ||
        order.orderStatus === "PAYMENT_REJECTED";

      if (
        !isResubmittable ||
        !canTransitionOrder(order.orderType, order.orderStatus, "UTR_SUBMITTED")
      ) {
        throw new Error(
          `Payment proof cannot be submitted when order status is "${order.orderStatus}".`,
        );
      }

      // Update UTR, optional screenshot key, and transition to UTR_SUBMITTED
      await tx
        .update(ordersTable)
        .set({
          upiUtr: nextUtr,
          privateScreenshotKey: screenshotKey,
          orderStatus: "UTR_SUBMITTED",
        })
        .where(eq(ordersTable.id, order.id));

      // Notify admin that a UTR was submitted for verification
      await tx.insert(adminNotificationsTable).values({
        notificationType: "UTR_SUBMITTED",
        orderId: order.id,
        title: `UTR Submitted: ${order.humanReadableOrderNumber}`,
        message: `Customer submitted 12-digit UTR ${nextUtr} for order ${order.humanReadableOrderNumber}.`,
        isRead: false,
      });

      return order;
    });

    revalidatePath(`/track/${normalizedToken}`);
    revalidatePath("/admin");

    return {
      ok: true,
      orderNumber: updatedOrder.humanReadableOrderNumber,
      orderStatus: "UTR_SUBMITTED",
    };
  } catch (error) {
    // Catch Postgres unique constraint violation (23505) on orders.upi_utr
    if (getPgErrorCode(error) === "23505") {
      return {
        ok: false,
        error:
          "This 12-digit UTR has already been submitted for another order.",
      };
    }

    const message =
      error instanceof Error
        ? error.message
        : "Unable to submit payment proof right now. Please try again.";

    return {
      ok: false,
      error: message,
    };
  }
}

// admin update order status
export type AdminUpdateOrderStatusActionResult =
  | {
      ok: true;
      orderId: number;
      previousStatus: SaleOrderStatus;
      newStatus: SaleOrderStatus;
      stockRestored: boolean;
    }
  | {
      ok: false;
      error: string;
    };

export async function adminUpdateOrderStatusAction(
  orderId: number,
  nextStatus: SaleOrderStatus,
  meta: TransitionSaleOrderMeta = {},
): Promise<AdminUpdateOrderStatusActionResult> {
  try {
    await requireShopAdmin();

    if (!Number.isInteger(orderId) || orderId <= 0) {
      return {
        ok: false,
        error: "Invalid order ID.",
      };
    }

    const result = await transitionSaleOrderTx(orderId, nextStatus, meta);

    revalidatePath("/admin");
    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${orderId}`);

    if (result.stockRestored) {
      revalidatePath("/catalog");
    }

    return {
      ok: true,
      orderId: result.orderId,
      previousStatus: result.previousStatus,
      newStatus: result.newStatus,
      stockRestored: result.stockRestored,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to update order status right now. Please try again.";

    return {
      ok: false,
      error: message,
    };
  }
}

export type LookupOrderActionResult =
  | {
      ok: true;
      trackingToken: string;
      orderNumber: string;
    }
  | {
      ok: false;
      error: string;
    };

export async function lookupOrderAction(input: {
  orderNumber: string;
  phone: string;
}): Promise<LookupOrderActionResult> {
  const normalizedOrderNumber = input.orderNumber.trim().toUpperCase();
  const normalizedPhone = input.phone.replace(/\D/g, "").slice(-10);

  if (!normalizedOrderNumber) {
    return {
      ok: false,
      error: "Please enter your order number (e.g. NJ-2026-482910).",
    };
  }

  if (normalizedPhone.length !== 10) {
    return {
      ok: false,
      error: "Please enter a valid 10-digit mobile number.",
    };
  }

  try {
    const order = await lookupOrderByNumberAndPhone(
      normalizedOrderNumber,
      normalizedPhone,
    );

    if (!order) {
      return {
        ok: false,
        error:
          "No matching order found for that order number and phone number.",
      };
    }

    return {
      ok: true,
      trackingToken: order.trackingToken,
      orderNumber: order.humanReadableOrderNumber,
    };
  } catch {
    return {
      ok: false,
      error: "Unable to look up your order right now. Please try again.",
    };
  }
}
