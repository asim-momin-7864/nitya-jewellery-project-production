import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatINR } from "../../src/lib/format";
import {
  ProductUpsertSchema,
  PublicUploadAuthSchema,
} from "../../src/lib/validations/catalog";
import { getPublicMediaUrl } from "../../src/lib/storage/url";

const mockDeleteFile = vi.fn();

vi.mock("@imagekit/nodejs", () => {
  return {
    default: class MockImageKit {
      files = {
        delete: mockDeleteFile,
      };
    },
  };
});

// src/actions/catalog.ts imports server-only modules at module load
vi.mock("@/db", () => ({
  db: {},
  withTransaction: vi.fn(),
}));
vi.mock("@/lib/auth/guards", () => ({
  requireShopAdmin: vi.fn(),
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { deleteImageKitFilesByIds } from "../../src/actions/catalog";

const MB = 1024 * 1024;

describe("PublicUploadAuthSchema", () => {
  it("accepts valid image/webp at or below 5 MB in whitelisted folders", () => {
    for (const folder of ["products", "hero", "reviews"] as const) {
      const result = PublicUploadAuthSchema.safeParse({
        folder,
        fileName: "necklace.webp",
        contentType: "image/webp",
        byteSize: 5 * MB,
      });

      expect(result.success).toBe(true);
    }
  });

  it("accepts valid video/mp4 at or below 20 MB in whitelisted folders", () => {
    const result = PublicUploadAuthSchema.safeParse({
      folder: "hero",
      fileName: "bridal-showcase.mp4",
      contentType: "video/mp4",
      byteSize: 20 * MB,
    });

    expect(result.success).toBe(true);
  });

  it("rejects image/svg+xml", () => {
    const result = PublicUploadAuthSchema.safeParse({
      folder: "products",
      fileName: "vector.svg",
      contentType: "image/svg+xml",
      byteSize: 1024,
    });

    expect(result.success).toBe(false);
  });

  it("rejects disallowed .exe MIME type", () => {
    const result = PublicUploadAuthSchema.safeParse({
      folder: "products",
      fileName: "malware.exe",
      contentType: "application/x-msdownload",
      byteSize: 1024,
    });

    expect(result.success).toBe(false);
  });

  it("rejects non-whitelisted folders", () => {
    const result = PublicUploadAuthSchema.safeParse({
      folder: "private-proofs",
      fileName: "photo.webp",
      contentType: "image/webp",
      byteSize: 1024,
    });

    expect(result.success).toBe(false);
  });

  it("rejects a 25 MB video/mp4", () => {
    const result = PublicUploadAuthSchema.safeParse({
      folder: "hero",
      fileName: "too-large.mp4",
      contentType: "video/mp4",
      byteSize: 25 * MB,
    });

    expect(result.success).toBe(false);
  });
});

describe("formatINR", () => {
  it("formats whole rupees with Indian grouping and no decimals", () => {
    expect(formatINR(1500)).toBe("₹1,500");
    expect(formatINR(250)).toBe("₹250");
    expect(formatINR(0)).toBe("₹0");
  });

  it("does not include decimal places", () => {
    expect(formatINR(1500)).not.toContain(".");
    expect(formatINR(250)).not.toContain(".");
    expect(formatINR(0)).not.toContain(".");
  });
});

describe("ProductUpsertSchema", () => {
  const validBaseProduct = {
    title: "Royal Kemp Bridal Set",
    categoryId: 1,
    description: "Matte gold finish",
    salePrice: 250,
    stockQuantity: 3,
    isRentable: true,
    isFeatured: false,
    isActive: true,
    images: [],
  };

  it("accepts whole integer prices and quantities including 0", () => {
    const result = ProductUpsertSchema.safeParse({
      ...validBaseProduct,
      salePrice: 0,
      stockQuantity: 0,
    });

    expect(result.success).toBe(true);
  });

  it("accepts { filePath, fileId } objects including null fileId up to 6 images", () => {
    const sixImages = Array.from({ length: 6 }, (_, i) => ({
      filePath: `products/img-${i + 1}.webp`,
      fileId: i % 2 === 0 ? `ik_file_${i + 1}` : null,
    }));

    const result = ProductUpsertSchema.safeParse({
      ...validBaseProduct,
      images: sixImages,
    });

    expect(result.success).toBe(true);
  });

  it("rejects decimal salePrice and stockQuantity values", () => {
    const decimalPrice = ProductUpsertSchema.safeParse({
      ...validBaseProduct,
      salePrice: 250.5,
    });
    const decimalStock = ProductUpsertSchema.safeParse({
      ...validBaseProduct,
      stockQuantity: 2.5,
    });

    expect(decimalPrice.success).toBe(false);
    expect(decimalStock.success).toBe(false);
  });

  it("rejects negative salePrice and stockQuantity values", () => {
    const negativePrice = ProductUpsertSchema.safeParse({
      ...validBaseProduct,
      salePrice: -10,
    });
    const negativeStock = ProductUpsertSchema.safeParse({
      ...validBaseProduct,
      stockQuantity: -1,
    });

    expect(negativePrice.success).toBe(false);
    expect(negativeStock.success).toBe(false);
  });

  it("rejects 7 or more images", () => {
    const sevenImages = Array.from({ length: 7 }, (_, i) => ({
      filePath: `products/img-${i + 1}.webp`,
      fileId: `ik_file_${i + 1}`,
    }));

    const result = ProductUpsertSchema.safeParse({
      ...validBaseProduct,
      images: sevenImages,
    });

    expect(result.success).toBe(false);
  });
});

describe("getPublicMediaUrl", () => {
  const originalEndpoint = process.env.IMAGEKIT_URL_ENDPOINT;

  beforeEach(() => {
    process.env.IMAGEKIT_URL_ENDPOINT = "https://ik.imagekit.io/nitya";
  });

  afterEach(() => {
    if (originalEndpoint === undefined) {
      delete process.env.IMAGEKIT_URL_ENDPOINT;
    } else {
      process.env.IMAGEKIT_URL_ENDPOINT = originalEndpoint;
    }
  });

  it("cleanly joins endpoint and filePath without double slashes", () => {
    process.env.IMAGEKIT_URL_ENDPOINT = "https://ik.imagekit.io/nitya";
    expect(getPublicMediaUrl("products/ring.webp")).toBe(
      "https://ik.imagekit.io/nitya/products/ring.webp",
    );

    process.env.IMAGEKIT_URL_ENDPOINT = "https://ik.imagekit.io/nitya/";
    expect(getPublicMediaUrl("/products/ring.webp")).toBe(
      "https://ik.imagekit.io/nitya/products/ring.webp",
    );
    expect(getPublicMediaUrl("products/ring.webp")).toBe(
      "https://ik.imagekit.io/nitya/products/ring.webp",
    );

    process.env.IMAGEKIT_URL_ENDPOINT = "https://ik.imagekit.io/nitya";
    expect(getPublicMediaUrl("/products/ring.webp")).toBe(
      "https://ik.imagekit.io/nitya/products/ring.webp",
    );
  });

  it("returns empty string for empty, null, or undefined paths", () => {
    expect(getPublicMediaUrl("")).toBe("");
    expect(getPublicMediaUrl(null)).toBe("");
    expect(getPublicMediaUrl(undefined)).toBe("");
  });
});

describe("deleteImageKitFilesByIds", () => {
  const originalPrivateKey = process.env.IMAGEKIT_PRIVATE_KEY;

  beforeEach(() => {
    process.env.IMAGEKIT_PRIVATE_KEY = "private_test_key";
    mockDeleteFile.mockReset();
    mockDeleteFile.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalPrivateKey === undefined) {
      delete process.env.IMAGEKIT_PRIVATE_KEY;
    } else {
      process.env.IMAGEKIT_PRIVATE_KEY = originalPrivateKey;
    }
  });

  it("ignores null, undefined, and empty/whitespace-only IDs", async () => {
    await deleteImageKitFilesByIds([null, undefined, "", "   ", "\t\n"]);

    expect(mockDeleteFile).not.toHaveBeenCalled();
  });

  it("deduplicates repeated IDs and calls files.delete once per unique ID", async () => {
    await deleteImageKitFilesByIds([
      "id_1",
      "id_2",
      "id_1",
      "  id_2  ",
      null,
      "id_3",
    ]);

    expect(mockDeleteFile).toHaveBeenCalledTimes(3);
    expect(mockDeleteFile).toHaveBeenNthCalledWith(1, "id_1");
    expect(mockDeleteFile).toHaveBeenNthCalledWith(2, "id_2");
    expect(mockDeleteFile).toHaveBeenNthCalledWith(3, "id_3");
  });

  it("swallows individual deletion failures and still deletes remaining IDs", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockDeleteFile
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("ImageKit 404"))
      .mockResolvedValueOnce(undefined);

    await expect(
      deleteImageKitFilesByIds(["id_1", "id_fail", "id_3"]),
    ).resolves.toBeUndefined();

    expect(mockDeleteFile).toHaveBeenCalledTimes(3);
    expect(mockDeleteFile).toHaveBeenNthCalledWith(1, "id_1");
    expect(mockDeleteFile).toHaveBeenNthCalledWith(2, "id_fail");
    expect(mockDeleteFile).toHaveBeenNthCalledWith(3, "id_3");
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });
});
