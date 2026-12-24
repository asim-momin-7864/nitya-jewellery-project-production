import crypto from "crypto";
import { asc, eq, inArray, sql, and } from "drizzle-orm";
import { db, withTransaction } from "@/db";
import {
  adminNotificationsTable,
  customersTable,
  orderItemsTable,
  ordersTable,
  productsTable,
  storeSettingsTable,
} from "@/db/schema";
import {
  calculateOrderTotals,
  calculateShippingFee,
} from "@/lib/domain/pricing";
import type { SaleCheckoutInput } from "@/lib/validations/checkout";
import {
  SALE_STOCK_RESTORE_ON_CANCEL_STATUSES,
  canTransitionOrder,
  type SaleOrderStatus,
} from "@/lib/domain/state-machines";

export interface CreateSaleOrderResult {
  orderId: number;
  trackingToken: string;
  orderNumber: string;
  subtotal: number;
  shippingFee: number;
  totalPayable: number;
}

function generateTrackingToken(): string {
  // 24 random bytes -> 32-char URL-safe unguessable string
  return crypto.randomBytes(24).toString("base64url");
}

function generateHumanOrderNumber(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(100000, 999999);
  return `NJ-${year}-${suffix}`;
}

function normalizeAndSortCartItems(
  items: SaleCheckoutInput["items"],
): Array<{ productId: number; qty: number }> {
  const qtyByProductId = new Map<number, number>();

  // if user again add same product - so we just increase qty
  for (const item of items) {
    const existingQty = qtyByProductId.get(item.productId) ?? 0;
    qtyByProductId.set(item.productId, existingQty + item.qty);
  }

  const merged = Array.from(qtyByProductId.entries()).map(
    ([productId, qty]) => {
      return { productId, qty };
    },
  );

  merged.sort((a, b) => a.productId - b.productId);
  return merged;
}

export async function createSaleOrderTx(
  input: SaleCheckoutInput,
): Promise<CreateSaleOrderResult> {
  const sortedItems = normalizeAndSortCartItems(input.items);

  if (sortedItems.length === 0) {
    throw new Error("Your cart is empty.");
  }

  const productIds = sortedItems.map((item) => item.productId);

  return await withTransaction(async (tx) => {
    // load store_settings and block checkout if ordersTable are paused
    const [settings] = await tx.select().from(storeSettingsTable).limit(1);

    if (!settings) {
      throw new Error("Store settings are not configured.");
    }

    if (settings.ordersPaused === true) {
      throw new Error(
        "Orders are temporarily paused by the store. Please try again later.",
      );
    }

    // lock all requested productsTable in ascending ID order (deadlock prevention)
    const lockedProducts = await tx
      .select({
        id: productsTable.id,
        title: productsTable.title,
        salePrice: productsTable.salePrice,
        stockQuantity: productsTable.stockQuantity,
        isActive: productsTable.isActive,
      })
      .from(productsTable)
      .where(inArray(productsTable.id, productIds))
      .orderBy(asc(productsTable.id))
      .for("update");

    if (lockedProducts.length !== productIds.length) {
      throw new Error("One or more products in your cart no longer exist.");
    }

    // build a quick lookup map
    const productById = new Map(
      lockedProducts.map((product) => [product.id, product]),
    );

    // validate availability & stock, and prepare server-side line items
    const pricedLineItems: Array<{
      productId: number;
      nameSnapshot: string;
      unitPriceSnapshot: number;
      qty: number;
      remainingStock: number;
    }> = [];

    for (const cartItem of sortedItems) {
      const product = productById.get(cartItem.productId);

      // checks for availability / exists
      if (!product || !product.isActive) {
        throw new Error(
          `Product "${product?.title ?? cartItem.productId}" is no longer available.`,
        );
      }

      // check for quantity
      if (product.stockQuantity < cartItem.qty) {
        throw new Error(
          `Insufficient stock for "${product.title}". Only ${product.stockQuantity} left.`,
        );
      }

      pricedLineItems.push({
        productId: product.id,
        nameSnapshot: product.title,
        unitPriceSnapshot: product.salePrice,
        qty: cartItem.qty,
        remainingStock: product.stockQuantity - cartItem.qty,
      });
    }

    // recalculate shipping & totals strictly on the server (integer rupees)
    // check
    if (
      settings.puneShippingFee === null ||
      settings.outsidePuneShippingFee === null
    ) {
      throw new Error("Shipping fees are not configured in store settings.");
    }
    const shippingFee = calculateShippingFee(input.pincode, {
      puneShippingFee: settings.puneShippingFee,
      outsidePuneShippingFee: settings.outsidePuneShippingFee,
    });

    const totals = calculateOrderTotals(
      pricedLineItems.map((line) => ({
        unitPrice: line.unitPriceSnapshot,
        qty: line.qty,
      })),
      shippingFee,
    );

    // decrement stock for each locked product
    for (const line of pricedLineItems) {
      await tx
        .update(productsTable)
        .set({
          stockQuantity: sql`${productsTable.stockQuantity} - ${line.qty}`,
        })
        .where(eq(productsTable.id, line.productId));
    }

    // upsert customer by normalized phone
    const [customer] = await tx
      .insert(customersTable)
      .values({
        fullName: input.customerName,
        phone: input.phone,
        latestAddress: input.address,
        latestPincode: input.pincode,
      })
      .onConflictDoUpdate({
        target: customersTable.phone,
        set: {
          fullName: input.customerName,
          latestAddress: input.address,
          latestPincode: input.pincode,
        },
      })
      .returning({ id: customersTable.id });

    if (!customer) {
      throw new Error("Failed to save customer record.");
    }

    // insert order + order_items with snapshot fields
    const trackingToken = generateTrackingToken();
    const orderNumber = generateHumanOrderNumber();

    const [createdOrder] = await tx
      .insert(ordersTable)
      .values({
        customerId: customer.id,
        orderType: "SALE",
        orderStatus: "AWAITING_PAYMENT",
        trackingToken: trackingToken,
        humanReadableOrderNumber: orderNumber,
        customerNameSnapshot: input.customerName,
        customerPhoneSnapshot: input.phone,
        customerAddressSnapshot: input.address,
        customerPincodeSnapshot: input.pincode,
        adminNote: input.notes,
        subtotal: totals.subtotal,
        shippingFee: totals.shippingFee,
        totalPayable: totals.totalPayable,
      })
      .returning({ id: ordersTable.id });

    if (!createdOrder) {
      throw new Error("Failed to create order.");
    }

    await tx.insert(orderItemsTable).values(
      pricedLineItems.map((line) => ({
        orderId: createdOrder.id,
        productId: line.productId,
        productNameSnapshot: line.nameSnapshot,
        productUnitPrice: line.unitPriceSnapshot,
        quantity: line.qty,
        lineTotal: line.unitPriceSnapshot * line.qty,
      })),
    );

    // insert admin notifications (NEW_SALE_ORDER + LOW_STOCK if remaining <= 1)
    const notificationsToInsert: Array<
      typeof adminNotificationsTable.$inferInsert
    > = [
      {
        notificationType: "NEW_SALE_ORDER",
        orderId: createdOrder.id,
        title: `New Sale Order ${orderNumber}`,
        message: `New sale order ${orderNumber} placed by ${input.customerName} (₹${totals.totalPayable}).`,
        isRead: false,
      },
    ];

    for (const line of pricedLineItems) {
      if (line.remainingStock <= 1) {
        notificationsToInsert.push({
          notificationType: "LOW_STOCK",
          orderId: createdOrder.id,
          productId: line.productId,
          title: `Low Stock: ${line.nameSnapshot}`,
          message: `Low stock alert: "${line.nameSnapshot}" has ${line.remainingStock} left after order ${orderNumber}.`,
          isRead: false,
        });
      }
    }

    await tx.insert(adminNotificationsTable).values(notificationsToInsert);

    return {
      orderId: createdOrder.id,
      trackingToken: trackingToken,
      orderNumber: orderNumber,
      subtotal: totals.subtotal,
      shippingFee: totals.shippingFee,
      totalPayable: totals.totalPayable,
    };
  });
}

// sales order

export interface TransitionSaleOrderMeta {
  adminNote?: string | null;
}

export interface TransitionSaleOrderResult {
  orderId: number;
  previousStatus: SaleOrderStatus;
  newStatus: SaleOrderStatus;
  stockRestored: boolean;
}

export async function transitionSaleOrderTx(
  orderId: number,
  nextStatus: SaleOrderStatus,
  meta: TransitionSaleOrderMeta = {},
): Promise<TransitionSaleOrderResult> {
  return await withTransaction(async (tx) => {
    // lock the order row FOR UPDATE so concurrent clicks cannot race
    const [order] = await tx
      .select({
        id: ordersTable.id,
        orderType: ordersTable.orderType,
        orderStatus: ordersTable.orderStatus,
      })
      .from(ordersTable)
      .where(eq(ordersTable.id, orderId))
      .for("update");

    if (!order) {
      throw new Error(`Order #${orderId} not found.`);
    }

    if (order.orderType !== "SALE") {
      throw new Error(`Order #${orderId} is not a SALE order.`);
    }

    const previousStatus = order.orderStatus as SaleOrderStatus;

    // enforce pure state-machine allow-list
    if (!canTransitionOrder("SALE", previousStatus, nextStatus)) {
      throw new Error(
        `Invalid status transition from "${previousStatus}" to "${nextStatus}".`,
      );
    }

    // stock restoration guard:
    //    Only restore stock when moving to CANCELLED from a pre-verification held state.
    //    Because CANCELLED has no allowed next states, stock cannot be double-restored.
    let stockRestored = false;

    const shouldRestoreStock =
      nextStatus === "CANCELLED" &&
      SALE_STOCK_RESTORE_ON_CANCEL_STATUSES.includes(previousStatus);

    if (shouldRestoreStock) {
      // Sort by productId ascending so stock updates follow the same lock order as createSaleOrderTx
      const items = await tx
        .select({
          productId: orderItemsTable.productId,
          quantity: orderItemsTable.quantity,
        })
        .from(orderItemsTable)
        .where(eq(orderItemsTable.orderId, orderId))
        .orderBy(asc(orderItemsTable.productId));

      for (const item of items) {
        // re adding reduced quantity again to productsTable
        await tx
          .update(productsTable)
          .set({
            stockQuantity: sql`${productsTable.stockQuantity} + ${item.quantity}`,
          })
          .where(eq(productsTable.id, item.productId));
      }

      stockRestored = items.length > 0;
    }

    // Update order status and optional metadata
    const updatePayload: Partial<typeof ordersTable.$inferInsert> = {
      orderStatus: nextStatus,
    };

    if (meta.adminNote !== undefined) {
      updatePayload.adminNote = meta.adminNote;
    }

    await tx
      .update(ordersTable)
      .set(updatePayload)
      .where(eq(ordersTable.id, orderId));

    return {
      orderId: order.id,
      previousStatus,
      newStatus: nextStatus,
      stockRestored,
    };
  });
}

// fetch order id

export interface TrackedOrderItem {
  id: number;
  productId: number;
  productNameSnapshot: string;
  productUnitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface TrackedOrder {
  id: number;
  humanReadableOrderNumber: string;
  trackingToken: string;
  orderType: "SALE" | "RENTAL";
  orderStatus: string;
  subtotal: number;
  shippingFee: number;
  totalPayable: number;
  upiUtr: string | null;
  privateScreenshotKey: string | null;
  adminNote: string | null;
  createdAt: Date;
  customer: {
    fullName: string;
    latestAddress: string;
    latestPincode: string;
  };
  items: TrackedOrderItem[];
}

// Fetches an order by its unguessable trackingToken along with its line items

export async function getOrderByToken(
  token: string,
): Promise<TrackedOrder | null> {
  const normalizedToken = token.trim();

  if (!normalizedToken) {
    return null;
  }

  const [orderRow] = await db
    .select({
      id: ordersTable.id,
      humanReadableOrderNumber: ordersTable.humanReadableOrderNumber,
      trackingToken: ordersTable.trackingToken,
      orderType: ordersTable.orderType,
      orderStatus: ordersTable.orderStatus,
      subtotal: ordersTable.subtotal,
      shippingFee: ordersTable.shippingFee,
      totalPayable: ordersTable.totalPayable,
      upiUtr: ordersTable.upiUtr,
      privateScreenshotKey: ordersTable.privateScreenshotKey,
      adminNote: ordersTable.adminNote,
      createdAt: ordersTable.createdAt,
      customerFullName: customersTable.fullName,
      customerAddress: customersTable.latestAddress,
      customerPincode: customersTable.latestPincode,
    })
    .from(ordersTable)
    .innerJoin(customersTable, eq(ordersTable.customerId, customersTable.id))
    .where(eq(ordersTable.trackingToken, normalizedToken))
    .limit(1);

  if (!orderRow) {
    return null;
  }

  const rawItems = await db
    .select({
      id: orderItemsTable.id,
      productId: orderItemsTable.productId,
      productNameSnapshot: orderItemsTable.productNameSnapshot,
      productUnitPrice: orderItemsTable.productUnitPrice,
      quantity: orderItemsTable.quantity,
    })
    .from(orderItemsTable)
    .where(eq(orderItemsTable.orderId, orderRow.id));

  const items: TrackedOrderItem[] = rawItems.map((item) => ({
    ...item,
    lineTotal: item.productUnitPrice * item.quantity,
  }));

  return {
    id: orderRow.id,
    humanReadableOrderNumber: orderRow.humanReadableOrderNumber,
    trackingToken: orderRow.trackingToken,
    orderType: orderRow.orderType,
    orderStatus: orderRow.orderStatus,
    subtotal: orderRow.subtotal,
    shippingFee: orderRow.shippingFee,
    totalPayable: orderRow.totalPayable,
    upiUtr: orderRow.upiUtr,
    privateScreenshotKey: orderRow.privateScreenshotKey,
    adminNote: orderRow.adminNote,
    createdAt: orderRow.createdAt,
    customer: {
      fullName: orderRow.customerFullName,
      latestAddress: orderRow.customerAddress,
      latestPincode: orderRow.customerPincode,
    },
    items,
  };
}

// orders check by phone number or tracking-number (human readable)

export interface OrderLookupResult {
  id: number;
  humanReadableOrderNumber: string;
  trackingToken: string;
  orderType: "SALE" | "RENTAL";
  orderStatus: string;
}

export async function lookupOrderByNumberAndPhone(
  orderNumber: string,
  phone: string,
): Promise<OrderLookupResult | null> {
  const normalizedOrderNumber = orderNumber.trim().toUpperCase();
  const normalizedPhone = phone.trim();

  if (!normalizedOrderNumber || !normalizedPhone) {
    return null;
  }

  const [order] = await db
    .select({
      id: ordersTable.id,
      humanReadableOrderNumber: ordersTable.humanReadableOrderNumber,
      trackingToken: ordersTable.trackingToken,
      orderType: ordersTable.orderType,
      orderStatus: ordersTable.orderStatus,
    })
    .from(ordersTable)
    .innerJoin(customersTable, eq(ordersTable.customerId, customersTable.id)) // only those rows who matches order number from order table and have customer table who matches phone number
    .where(
      and(
        eq(ordersTable.humanReadableOrderNumber, normalizedOrderNumber),
        eq(customersTable.phone, normalizedPhone), // phone number is for extra security - not easy to guess just tracking token
        // but we did not use any field from customers coulmn
      ),
    )
    .limit(1);

  return order ?? null;
}
