export type OrderType = "SALE" | "RENTAL";

export type SaleOrderStatus =
  | "AWAITING_PAYMENT"
  | "UTR_SUBMITTED"
  | "PAYMENT_REJECTED"
  | "VERIFIED_PAID"
  | "PACKED"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED";

export type RentalOrderStatus =
  | "AWAITING_PAYMENT"
  | "UTR_SUBMITTED"
  | "PAYMENT_REJECTED"
  | "VERIFIED_PAID"
  | "ACTIVE_RENTAL"
  | "OVERDUE"
  | "RETURNED"
  | "CANCELLED";

export type AnyOrderStatus = SaleOrderStatus | RentalOrderStatus;

const SALE_TRANSITIONS: Record<SaleOrderStatus, readonly SaleOrderStatus[]> = {
  AWAITING_PAYMENT: ["UTR_SUBMITTED", "CANCELLED"],
  UTR_SUBMITTED: ["VERIFIED_PAID", "PAYMENT_REJECTED", "CANCELLED"],
  PAYMENT_REJECTED: ["UTR_SUBMITTED", "CANCELLED"],
  VERIFIED_PAID: ["PACKED", "SHIPPED", "CANCELLED"],
  PACKED: ["SHIPPED", "DELIVERED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

const RENTAL_TRANSITIONS: Record<
  RentalOrderStatus,
  readonly RentalOrderStatus[]
> = {
  AWAITING_PAYMENT: ["UTR_SUBMITTED", "CANCELLED"],
  UTR_SUBMITTED: ["VERIFIED_PAID", "PAYMENT_REJECTED", "CANCELLED"],
  PAYMENT_REJECTED: ["UTR_SUBMITTED", "CANCELLED"],
  VERIFIED_PAID: ["ACTIVE_RENTAL", "CANCELLED"],
  ACTIVE_RENTAL: ["RETURNED", "OVERDUE"],
  OVERDUE: ["RETURNED"],
  RETURNED: [],
  CANCELLED: [],
};

// States where a SALE order is still holding reserved stock before payment verification.Cancelling from one of these states should restore products.stock_quantity once.

export const SALE_STOCK_RESTORE_ON_CANCEL_STATUSES: readonly SaleOrderStatus[] =
  ["AWAITING_PAYMENT", "UTR_SUBMITTED", "PAYMENT_REJECTED"];

// Returns all legal next statuses from the current status for a given order type.
// so we properly check status and only allowed next possible status to avoid frauds or mistakes
export function getNextAllowedStatuses(
  type: OrderType,
  currentStatus: string,
): readonly string[] {
  if (type === "SALE") {
    const allowed = SALE_TRANSITIONS[currentStatus as SaleOrderStatus];
    return allowed ?? [];
  }

  if (type === "RENTAL") {
    const allowed = RENTAL_TRANSITIONS[currentStatus as RentalOrderStatus];
    return allowed ?? [];
  }

  return [];
}

// to properly check order status in backend to avoid fraud status-  Pure guard enforcing legal SALE and RENTAL status transitions.

export function canTransitionOrder(
  type: OrderType,
  fromStatus: string,
  toStatus: string,
): boolean {
  const allowedNext = getNextAllowedStatuses(type, fromStatus);
  return allowedNext.includes(toStatus);
}
