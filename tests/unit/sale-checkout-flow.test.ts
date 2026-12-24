import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  adminNotificationsTable,
  customersTable,
  orderItemsTable,
  ordersTable,
  productsTable,
  storeSettingsTable,
} from "@/db/schema";

const dialect = new PgDialect();

interface FakeProduct {
  id: number;
  title: string;
  salePrice: number;
  stockQuantity: number;
  isActive: boolean;
}

interface FakeCustomer {
  id: number;
  fullName: string;
  phone: string;
  latestAddress: string;
  latestPincode: string;
}

interface FakeOrder {
  id: number;
  customerId: number;
  orderType: "SALE" | "RENTAL";
  orderStatus: string;
  trackingToken: string;
  humanReadableOrderNumber: string;
  customerNameSnapshot: string;
  customerPhoneSnapshot: string;
  customerAddressSnapshot: string;
  customerPincodeSnapshot: string;
  upiUtr: string | null;
  privateScreenshotKey: string | null;
  adminNote: string | null;
  subtotal: number;
  shippingFee: number;
  totalPayable: number;
}

interface FakeOrderItem {
  id: number;
  orderId: number;
  productId: number;
  productNameSnapshot: string;
  productUnitPrice: number;
  quantity: number;
}

interface FakeNotification {
  id: number;
  notificationType: string;
  orderId: number | null;
  productId: number | null;
  title: string;
  message: string | null;
  isRead: boolean;
}

interface FakeDbState {
  storeSettings: Array<{
    id: number;
    puneShippingFee: number | null;
    outsidePuneShippingFee: number | null;
    ordersPaused: boolean;
  }>;
  products: FakeProduct[];
  customers: FakeCustomer[];
  orders: FakeOrder[];
  orderItems: FakeOrderItem[];
  notifications: FakeNotification[];
  nextId: number;
}

let state: FakeDbState;

function applySqlArithmetic(current: number, value: unknown): number {
  if (
    typeof value === "object" &&
    value !== null &&
    "queryChunks" in value &&
    Array.isArray((value as { queryChunks: unknown[] }).queryChunks)
  ) {
    const chunks = (value as { queryChunks: unknown[] }).queryChunks;
    const opChunk = chunks.find(
      (c) =>
        typeof c === "object" &&
        c !== null &&
        "value" in c &&
        Array.isArray((c as { value: unknown[] }).value) &&
        ((c as { value: string[] }).value[0].includes("-") ||
          (c as { value: string[] }).value[0].includes("+")),
    ) as { value: string[] } | undefined;
    const delta = chunks.find((c) => typeof c === "number") as
      | number
      | undefined;

    if (opChunk && typeof delta === "number") {
      return opChunk.value[0].includes("-")
        ? current - delta
        : current + delta;
    }
  }
  return value as number;
}

function getWhereInfo(whereClause: unknown): {
  sqlText: string;
  params: unknown[];
} {
  if (!whereClause) {
    return { sqlText: "", params: [] };
  }
  const built = dialect.sqlToQuery(
    whereClause as Parameters<PgDialect["sqlToQuery"]>[0],
  );
  return { sqlText: built.sql, params: built.params };
}

function createFakeTx() {
  return {
    select: () => ({
      from: (table: unknown) => {
        const makeResult = (rows: unknown[]) => {
          const chain = {
            limit: async (n: number) => rows.slice(0, n),
            orderBy: () => ({
              for: async () => rows,
              then: (resolve: (v: unknown[]) => unknown) => resolve(rows),
            }),
            for: async () => rows,
            then: (resolve: (v: unknown[]) => unknown) => resolve(rows),
          };
          return chain;
        };

        return {
          limit: async (n: number) => {
            if (table === storeSettingsTable) {
              return state.storeSettings.slice(0, n);
            }
            return [];
          },
          where: (whereClause: unknown) => {
            const { sqlText, params } = getWhereInfo(whereClause);

            if (table === productsTable) {
              const ids = params.map(Number);
              const rows = state.products
                .filter((p) => ids.includes(p.id))
                .sort((a, b) => a.id - b.id)
                .map((p) => ({ ...p }));
              return makeResult(rows);
            }

            if (table === ordersTable) {
              let rows: FakeOrder[] = [];
              if (sqlText.includes("tracking_token")) {
                rows = state.orders.filter(
                  (o) => o.trackingToken === params[0],
                );
              } else if (sqlText.includes("id")) {
                rows = state.orders.filter((o) => o.id === Number(params[0]));
              }
              return makeResult(rows.map((o) => ({ ...o })));
            }

            if (table === orderItemsTable) {
              const orderId = Number(params[0]);
              const rows = state.orderItems
                .filter((item) => item.orderId === orderId)
                .sort((a, b) => a.productId - b.productId)
                .map((item) => ({ ...item }));
              return makeResult(rows);
            }

            return makeResult([]);
          },
        };
      },
    }),

    insert: (table: unknown) => ({
      values: (values: Record<string, unknown> | Array<Record<string, unknown>>) => {
        if (table === customersTable) {
          const row = values as Record<string, unknown>;
          const execute = () => {
            const existing = state.customers.find(
              (c) => c.phone === row.phone,
            );
            if (existing) {
              existing.fullName = row.fullName as string;
              existing.latestAddress = row.latestAddress as string;
              existing.latestPincode = row.latestPincode as string;
              return [{ id: existing.id }];
            }
            const created: FakeCustomer = {
              id: state.nextId++,
              fullName: row.fullName as string,
              phone: row.phone as string,
              latestAddress: row.latestAddress as string,
              latestPincode: row.latestPincode as string,
            };
            state.customers.push(created);
            return [{ id: created.id }];
          };

          return {
            onConflictDoUpdate: () => ({
              returning: async () => execute(),
            }),
            returning: async () => execute(),
          };
        }

        if (table === ordersTable) {
          const row = values as Record<string, unknown>;
          const created: FakeOrder = {
            id: state.nextId++,
            customerId: row.customerId as number,
            orderType: row.orderType as "SALE" | "RENTAL",
            orderStatus: row.orderStatus as string,
            trackingToken: row.trackingToken as string,
            humanReadableOrderNumber: row.humanReadableOrderNumber as string,
            customerNameSnapshot: row.customerNameSnapshot as string,
            customerPhoneSnapshot: row.customerPhoneSnapshot as string,
            customerAddressSnapshot: row.customerAddressSnapshot as string,
            customerPincodeSnapshot: row.customerPincodeSnapshot as string,
            upiUtr: (row.upiUtr as string | null) ?? null,
            privateScreenshotKey:
              (row.privateScreenshotKey as string | null) ?? null,
            adminNote: (row.adminNote as string | null) ?? null,
            subtotal: row.subtotal as number,
            shippingFee: row.shippingFee as number,
            totalPayable: row.totalPayable as number,
          };
          state.orders.push(created);
          return {
            returning: async () => [{ id: created.id }],
          };
        }

        if (table === orderItemsTable) {
          const rows = Array.isArray(values) ? values : [values];
          for (const row of rows) {
            state.orderItems.push({
              id: state.nextId++,
              orderId: row.orderId as number,
              productId: row.productId as number,
              productNameSnapshot: row.productNameSnapshot as string,
              productUnitPrice: row.productUnitPrice as number,
              quantity: row.quantity as number,
            });
          }
          return Promise.resolve();
        }

        if (table === adminNotificationsTable) {
          const rows = Array.isArray(values) ? values : [values];
          for (const row of rows) {
            state.notifications.push({
              id: state.nextId++,
              notificationType: row.notificationType as string,
              orderId: (row.orderId as number | null) ?? null,
              productId: (row.productId as number | null) ?? null,
              title: row.title as string,
              message: (row.message as string | null) ?? null,
              isRead: Boolean(row.isRead),
            });
          }
          return Promise.resolve();
        }

        return Promise.resolve();
      },
    }),

    update: (table: unknown) => ({
      set: (patch: Record<string, unknown>) => ({
        where: async (whereClause: unknown) => {
          const { params } = getWhereInfo(whereClause);
          const targetId = Number(params[0]);

          if (table === productsTable) {
            const product = state.products.find((p) => p.id === targetId);
            if (product && "stockQuantity" in patch) {
              product.stockQuantity = applySqlArithmetic(
                product.stockQuantity,
                patch.stockQuantity,
              );
            }
          }

          if (table === ordersTable) {
            const order = state.orders.find((o) => o.id === targetId);
            if (!order) return;

            // Enforce UNIQUE constraint on orders.upi_utr like Postgres (code 23505)
            if (typeof patch.upiUtr === "string") {
              const duplicate = state.orders.find(
                (o) => o.id !== order.id && o.upiUtr === patch.upiUtr,
              );
              if (duplicate) {
                const pgError = new Error(
                  'duplicate key value violates unique constraint "orders_upi_utr_unique"',
                ) as Error & { code: string };
                pgError.code = "23505";
                throw pgError;
              }
            }

            Object.assign(order, patch);
          }
        },
      }),
    }),
  };
}

const mockRequireShopAdmin = vi.fn();

vi.mock("@/db", () => ({
  db: {},
  withTransaction: vi.fn(async <T>(fn: (tx: unknown) => Promise<T>) => {
    // Snapshot state so thrown errors mimic Postgres transaction rollback
    const snapshot = structuredClone(state);
    try {
      return await fn(createFakeTx());
    } catch (error) {
      state = snapshot;
      throw error;
    }
  }),
}));

vi.mock("@/lib/auth/guards", () => ({
  requireShopAdmin: () => mockRequireShopAdmin(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { createSaleOrderTx, transitionSaleOrderTx } from "@/db/orders";
import {
  adminUpdateOrderStatusAction,
  submitUpiProofAction,
  type SubmitUpiProofInput,
} from "@/actions/orders";

describe("Slice 4 sale checkout flow (isolated in-memory transaction store)", () => {
  beforeEach(() => {
    mockRequireShopAdmin.mockReset();
    mockRequireShopAdmin.mockResolvedValue({
      sub: "1",
      role: "SHOP_ADMIN",
      name: "Shop Owner",
    });

    state = {
      storeSettings: [
        {
          id: 1,
          puneShippingFee: 50,
          outsidePuneShippingFee: 150,
          ordersPaused: false,
        },
      ],
      products: [
        {
          id: 1,
          title: "Royal Kemp Bridal Set",
          salePrice: 4500,
          stockQuantity: 4,
          isActive: true,
        },
        {
          id: 2,
          title: "Peacock Jhumka Earrings",
          salePrice: 450,
          stockQuantity: 2,
          isActive: true,
        },
      ],
      customers: [],
      orders: [],
      orderItems: [],
      notifications: [],
      nextId: 100,
    };
  });

  it("applies Pune (50) vs Mumbai (150) shipping fees and preserves immutable order snapshots", async () => {
    const puneOrder = await createSaleOrderTx({
      customerName: "Priya Sharma",
      phone: "9823012345",
      address: "Dehugaon, Pune",
      pincode: "411001",
      notes: null,
      items: [{ productId: 1, qty: 1 }],
    });

    expect(puneOrder.subtotal).toBe(4500);
    expect(puneOrder.shippingFee).toBe(50);
    expect(puneOrder.totalPayable).toBe(4550);

    const mumbaiOrder = await createSaleOrderTx({
      customerName: "Asha Mehta",
      phone: "9822054321",
      address: "Dadar West, Mumbai",
      pincode: "400001",
      notes: null,
      items: [{ productId: 1, qty: 1 }],
    });

    expect(mumbaiOrder.subtotal).toBe(4500);
    expect(mumbaiOrder.shippingFee).toBe(150);
    expect(mumbaiOrder.totalPayable).toBe(4650);

    // Mutate catalog product after checkout — historical snapshots must remain unchanged
    state.products[0].title = "Renamed Bridal Set";
    state.products[0].salePrice = 9999;

    const savedOrder = state.orders.find((o) => o.id === puneOrder.orderId);
    const savedItem = state.orderItems.find(
      (i) => i.orderId === puneOrder.orderId,
    );

    expect(savedOrder).toMatchObject({
      subtotal: 4500,
      shippingFee: 50,
      totalPayable: 4550,
      customerNameSnapshot: "Priya Sharma",
      customerPincodeSnapshot: "411001",
    });
    expect(savedItem).toMatchObject({
      productNameSnapshot: "Royal Kemp Bridal Set",
      productUnitPrice: 4500,
      quantity: 1,
    });
  });

  it("decrements stock accurately and emits LOW_STOCK only when remaining stock <= 1", async () => {
    // Product 1 starts at 4 -> buy 2 -> 2 remaining (> 1): NEW_SALE_ORDER only
    await createSaleOrderTx({
      customerName: "Priya Sharma",
      phone: "9823012345",
      address: "Dehugaon, Pune",
      pincode: "411001",
      notes: null,
      items: [{ productId: 1, qty: 2 }],
    });

    expect(state.products.find((p) => p.id === 1)?.stockQuantity).toBe(2);
    expect(
      state.notifications.filter((n) => n.notificationType === "NEW_SALE_ORDER"),
    ).toHaveLength(1);
    expect(
      state.notifications.filter((n) => n.notificationType === "LOW_STOCK"),
    ).toHaveLength(0);

    // Product 2 starts at 2 -> buy 1 -> 1 remaining (<= 1): NEW_SALE_ORDER + LOW_STOCK
    await createSaleOrderTx({
      customerName: "Sneha Patil",
      phone: "9822054321",
      address: "Alandi Road, Pune",
      pincode: "412105",
      notes: null,
      items: [{ productId: 2, qty: 1 }],
    });

    expect(state.products.find((p) => p.id === 2)?.stockQuantity).toBe(1);
    expect(
      state.notifications.filter((n) => n.notificationType === "NEW_SALE_ORDER"),
    ).toHaveLength(2);
    const lowStockAlerts = state.notifications.filter(
      (n) => n.notificationType === "LOW_STOCK",
    );
    expect(lowStockAlerts).toHaveLength(1);
    expect(lowStockAlerts[0].productId).toBe(2);
  });

  it("transitions to UTR_SUBMITTED on valid 12-digit UTR and returns friendly error on 23505 duplicate", async () => {
    const order1 = await createSaleOrderTx({
      customerName: "Priya Sharma",
      phone: "9823012345",
      address: "Dehugaon, Pune",
      pincode: "411001",
      notes: null,
      items: [{ productId: 1, qty: 1 }],
    });
    const order2 = await createSaleOrderTx({
      customerName: "Sneha Patil",
      phone: "9822054321",
      address: "Alandi Road, Pune",
      pincode: "412105",
      notes: null,
      items: [{ productId: 2, qty: 1 }],
    });

    // Note: submitUpiProofAction types `input` as `{ upiUtr }` while utrSubmitSchema
    // validates `{ upi_utr }`; passing the runtime schema key here to exercise the TX path.
    const payload = { upi_utr: "434289104512" } as unknown as SubmitUpiProofInput;

    const first = await submitUpiProofAction(order1.trackingToken, payload);
    expect(first).toEqual({
      ok: true,
      orderNumber: order1.orderNumber,
      orderStatus: "UTR_SUBMITTED",
    });
    expect(state.orders.find((o) => o.id === order1.orderId)?.orderStatus).toBe(
      "UTR_SUBMITTED",
    );

    // Reusing the exact same UTR on order2 must hit 23505 and return a friendly message
    const duplicate = await submitUpiProofAction(order2.trackingToken, payload);
    expect(duplicate).toEqual({
      ok: false,
      error: "This 12-digit UTR has already been submitted for another order.",
    });
    expect(state.orders.find((o) => o.id === order2.orderId)?.orderStatus).toBe(
      "AWAITING_PAYMENT",
    );
  });

  it("restores stock once on CANCELLED from AWAITING_PAYMENT and blocks double-cancel", async () => {
    const order = await createSaleOrderTx({
      customerName: "Priya Sharma",
      phone: "9823012345",
      address: "Dehugaon, Pune",
      pincode: "411001",
      notes: null,
      items: [{ productId: 1, qty: 2 }],
    });

    expect(state.products.find((p) => p.id === 1)?.stockQuantity).toBe(2);

    // First cancel succeeds and restores stock once (2 -> 4)
    const firstCancel = await adminUpdateOrderStatusAction(
      order.orderId,
      "CANCELLED",
    );
    expect(firstCancel).toEqual({
      ok: true,
      orderId: order.orderId,
      previousStatus: "AWAITING_PAYMENT",
      newStatus: "CANCELLED",
      stockRestored: true,
    });
    expect(state.products.find((p) => p.id === 1)?.stockQuantity).toBe(4);

    // Second cancel via action is blocked without double-restoring stock
    const secondCancelAction = await adminUpdateOrderStatusAction(
      order.orderId,
      "CANCELLED",
    );
    expect(secondCancelAction).toEqual({
      ok: false,
      error: 'Invalid status transition from "CANCELLED" to "CANCELLED".',
    });
    expect(state.products.find((p) => p.id === 1)?.stockQuantity).toBe(4);

    // Direct call to transitionSaleOrderTx also throws and leaves stock untouched
    await expect(
      transitionSaleOrderTx(order.orderId, "CANCELLED"),
    ).rejects.toThrow('Invalid status transition from "CANCELLED" to "CANCELLED".');
    expect(state.products.find((p) => p.id === 1)?.stockQuantity).toBe(4);
  });
});
