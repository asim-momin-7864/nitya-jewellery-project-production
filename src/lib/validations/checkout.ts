import { z } from "zod";

export const phoneSchema = z
  .string()
  .trim()
  .transform((rawValue) => {
    let cleaned = rawValue.replace(/[\s\-()]/g, "");

    if (cleaned.startsWith("+91")) {
      cleaned = cleaned.slice(3);
    } else if (cleaned.length === 12 && cleaned.startsWith("91")) {
      cleaned = cleaned.slice(2);
    }

    if (cleaned.length === 11 && cleaned.startsWith("0")) {
      cleaned = cleaned.slice(1);
    }

    return cleaned;
  })
  .refine((digits) => /^[6-9]\d{9}$/.test(digits), {
    message: "Enter a valid 10-digit Indian mobile number.",
  });

export const pincodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter a valid 6-digit PIN code.");

export const cartItemSchema = z.object({
  productId: z
    .number()
    .int("Product ID must be a whole number.")
    .positive("Product ID must be valid."),
  qty: z
    .number()
    .int("Quantity must be a whole number.")
    .min(1, "Quantity must be at least 1."),
});

export const saleCheckoutSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(2, "Enter your full name.")
    .max(120, "Name is too long."),
  phone: phoneSchema,
  address: z
    .string()
    .trim()
    .min(5, "Enter your complete delivery address.")
    .max(500, "Address is too long."),
  pincode: pincodeSchema,
  notes: z
    .string()
    .trim()
    .max(500, "Notes cannot exceed 500 characters.")
    .optional()
    .transform((value) => {
      if (!value || value.length === 0) {
        return null;
      }
      return value;
    }),
  items: z.array(cartItemSchema).min(1, "Your cart is empty."),
});

export const utrSubmitSchema = z.object({
  upi_utr: z
    .string()
    .trim()
    .regex(
      /^\d{12}$/,
      "UTR must be an exact 12-digit numeric reference number.",
    ),
  paymentScreenshotKey: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .nullable()
    .optional()
    .transform((value) => {
      if (!value || value.length === 0) {
        return null;
      }
      return value;
    }),
});

export const orderLookupSchema = z.object({
  human_readable_order_number: z
    .string()
    .trim()
    .min(3, "Enter a valid order number.")
    .max(64, "Order number is too long.")
    .transform((value) => value.toUpperCase()),
  phone: phoneSchema,
});

export type SaleCheckoutInput = z.infer<typeof saleCheckoutSchema>;
export type UtrSubmitInput = z.infer<typeof utrSubmitSchema>;
export type OrderLookupInput = z.infer<typeof orderLookupSchema>;
