import { describe, expect, it } from "vitest";
import { calculateShippingFee } from "@/lib/domain/pricing";
import { canTransitionOrder } from "@/lib/domain/state-machines";
import { utrSubmitSchema } from "@/lib/validations/checkout";

describe("calculateShippingFee", () => {
  const settings = {
    puneShippingFee: 50,
    outsidePuneShippingFee: 150,
  };

  it("returns puneShippingFee for 411001", () => {
    expect(calculateShippingFee("411001", settings)).toBe(50);
  });

  it("returns puneShippingFee for 412101", () => {
    expect(calculateShippingFee("412101", settings)).toBe(50);
  });

  it("returns outsidePuneShippingFee for 400001 (Mumbai)", () => {
    expect(calculateShippingFee("400001", settings)).toBe(150);
  });
});

describe("canTransitionOrder", () => {
  it("returns false for SALE AWAITING_PAYMENT -> SHIPPED", () => {
    expect(canTransitionOrder("SALE", "AWAITING_PAYMENT", "SHIPPED")).toBe(
      false,
    );
  });

  it("returns true for SALE UTR_SUBMITTED -> VERIFIED_PAID", () => {
    expect(canTransitionOrder("SALE", "UTR_SUBMITTED", "VERIFIED_PAID")).toBe(
      true,
    );
  });

  it("returns true for SALE PAYMENT_REJECTED -> UTR_SUBMITTED", () => {
    expect(
      canTransitionOrder("SALE", "PAYMENT_REJECTED", "UTR_SUBMITTED"),
    ).toBe(true);
  });

  it("returns false when cancelling an already-CANCELLED SALE order", () => {
    expect(canTransitionOrder("SALE", "CANCELLED", "CANCELLED")).toBe(false);
  });
});

describe("utrSubmitSchema", () => {
  it("accepts a valid 12-digit numeric UTR string", () => {
    const result = utrSubmitSchema.safeParse({
      upi_utr: "434289104512",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.upi_utr).toBe("434289104512");
    }
  });

  it("rejects an 11-digit UTR string", () => {
    const result = utrSubmitSchema.safeParse({
      upi_utr: "43428910451",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a 13-digit UTR string", () => {
    const result = utrSubmitSchema.safeParse({
      upi_utr: "4342891045123",
    });

    expect(result.success).toBe(false);
  });

  it("rejects an alphanumeric UTR string", () => {
    const result = utrSubmitSchema.safeParse({
      upi_utr: "T26120812345",
    });

    expect(result.success).toBe(false);
  });
});
