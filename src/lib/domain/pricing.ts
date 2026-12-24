export interface ShippingSettings {
  puneShippingFee: number;
  outsidePuneShippingFee: number;
}

export interface PricedLineItem {
  unitPrice: number;
  qty: number;
}

export interface OrderTotals {
  subtotal: number;
  shippingFee: number;
  totalPayable: number;
}

const PUNE_PINCODE_PREFIXES = ["411", "412"] as const;

// check amount is integer - to prevent wrong calculation of moneyß
function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer (rupees).`);
  }
}

// returns pune shipping fee for PIN codes starting with 411 or 412,otherwise returns the outside-Pune shipping fee
export function calculateShippingFee(
  pincode: string,
  settings: ShippingSettings,
): number {
  const normalizedPin = pincode.trim();

  // check
  assertNonNegativeInteger(settings.puneShippingFee, "puneShippingFee");
  assertNonNegativeInteger(
    settings.outsidePuneShippingFee,
    "outsidePuneShippingFee",
  );

  // pune check
  const isPune = PUNE_PINCODE_PREFIXES.some((prefix) => {
    return normalizedPin.startsWith(prefix);
  });

  if (isPune) {
    return settings.puneShippingFee;
  }

  return settings.outsidePuneShippingFee;
}

export function calculateOrderTotals(
  items: PricedLineItem[],
  shippingFee: number,
): OrderTotals {
  assertNonNegativeInteger(shippingFee, "shippingFee");

  let subtotal = 0;

  for (const item of items) {
    assertNonNegativeInteger(item.unitPrice, "unitPrice");

    // check
    if (!Number.isInteger(item.qty) || item.qty < 1) {
      throw new Error("qty must be a positive integer.");
    }

    subtotal += item.unitPrice * item.qty;
  }

  const totalPayable = subtotal + shippingFee;

  return {
    subtotal,
    shippingFee,
    totalPayable,
  };
}
