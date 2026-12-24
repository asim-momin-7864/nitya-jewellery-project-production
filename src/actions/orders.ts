"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import {
  saleCheckoutSchema,
  type SaleCheckoutInput,
} from "@/lib/validations/checkout";
import { createSaleOrderTx } from "@/db/orders";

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
  // Validate & normalize input (phone, pincode, cart items) on the server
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
    // Run atomic checkout transaction (stock lock, server pricing, order + notifications)
    const order = await createSaleOrderTx(parsed.data);

    // Revalidate storefront & admin views affected by stock/order changes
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
