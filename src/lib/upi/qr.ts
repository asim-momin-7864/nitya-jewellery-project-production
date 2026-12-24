import QRCode from "qrcode";

export interface UpiQrParams {
  upiId: string;
  payeeName: string;
  amountRupees: number;
  orderNumber: string;
}

export function buildUpiUri(params: UpiQrParams): string {
  const upiId = params.upiId.trim();
  const payeeName = params.payeeName.trim();
  const orderNumber = params.orderNumber.trim();

  if (!upiId) {
    throw new Error("UPI ID is required.");
  }

  if (!payeeName) {
    throw new Error("Payee name is required.");
  }

  if (!Number.isInteger(params.amountRupees) || params.amountRupees <= 0) {
    throw new Error("amountRupees must be a positive integer.");
  }

  if (!orderNumber) {
    throw new Error("Order number is required.");
  }

  const query = new URLSearchParams({
    pa: upiId,
    pn: payeeName,
    am: params.amountRupees.toFixed(2),
    tn: `Order ${orderNumber}`,
    cu: "INR",
  });

  return `upi://pay?${query.toString()}`;
}

/**
 * Generates a base64 PNG data URL for the given UPI payment parameters.
 * Runs cleanly on the server (Node.js) and returns a string safe for <img src="..." />.
 */
export async function generateUpiQrDataUrl(
  params: UpiQrParams,
): Promise<string> {
  const upiUri = buildUpiUri(params);

  const dataUrl = await QRCode.toDataURL(upiUri, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 320,
    color: {
      dark: "#000000ff",
      light: "#ffffffff",
    },
  });

  return dataUrl;
}
