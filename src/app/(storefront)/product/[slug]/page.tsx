export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { Image } from "@imagekit/next";

import { formatINR } from "@/lib/format";
import { getProductBySlug } from "@/db/queries";
import ProductGallery, {
  GalleryImageItem,
} from "@/components/custome/storefront/product-gallery";
import { AddToCartButton } from "@/components/custome/storefront/add-to-cart-button";

interface ProductDetailPageProps {
  params: Promise<{ slug: string }>;
}

export default async function ProductDetailPage({
  params,
}: ProductDetailPageProps) {
  const resolvedParams = await params;
  const data = await getProductBySlug(resolvedParams.slug);

  if (!data) {
    notFound();
  }

  const { product, imagesArray, reviews } = data;

  // Normalize nullable image keys for the gallery
  const galleryImages: GalleryImageItem[] = imagesArray
    .filter((img) => {
      return img.publicObjectKey !== null;
    })
    .map((img) => {
      return {
        id: img.id,
        publicObjectKey: img.publicObjectKey as string,
      };
    });

  const isInStock = product.stockQuantity > 0;

  let stockText = "Out of stock";
  let stockClass = "text-sm font-medium text-red-600";
  if (isInStock) {
    stockText = `In stock (${product.stockQuantity} available)`;
    stockClass = "text-sm font-medium text-emerald-700";
  }

  return (
    <main className="mx-auto max-w-6xl space-y-12 px-4 py-10">
      {/* Breadcrumb */}
      <nav className="text-sm text-neutral-500">
        <Link
          href="/catalog"
          className="hover:text-emerald-900 hover:underline"
        >
          Catalog
        </Link>
        <span className="mx-2">/</span>
        <span className="text-neutral-800">{product.title}</span>
      </nav>

      {/* Main Product Layout */}
      <section className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <ProductGallery title={product.title} images={galleryImages} />

        <div className="space-y-6">
          <div className="space-y-2 border-b border-emerald-900/15 pb-4">
            <h1 className="text-2xl font-semibold text-emerald-950 md:text-3xl">
              {product.title}
            </h1>
            <p className="text-2xl font-semibold text-emerald-900">
              {formatINR(product.salePrice)}
            </p>
            <p className={stockClass}>{stockText}</p>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-700">
              Description
            </h2>
            {product.description ? (
              <p className="whitespace-pre-line text-sm leading-relaxed text-neutral-700">
                {product.description}
              </p>
            ) : (
              <p className="text-sm text-neutral-500">
                No description added yet.
              </p>
            )}
          </div>

          {/* Placeholder Buy / Rent Action Bar (wired in Slices 4 & 5) */}
          <div className="space-y-3 rounded-xl border border-emerald-900/15 bg-white p-4">
            <div className="flex flex-col gap-3 sm:flex-row">
              <AddToCartButton
                product={{
                  productId: product.id,
                  slug: product.slug,
                  title: product.title,
                  salePrice: product.salePrice,
                  imageUrl: null,
                  stockQuantity: product.stockQuantity,
                }}
              />

              {product.isRentable && (
                <button
                  type="button"
                  disabled
                  className="flex-1 rounded-md border border-emerald-900 px-5 py-3 text-sm font-semibold text-emerald-950 opacity-60 cursor-not-allowed"
                >
                  Rent This Piece (Coming in Slice 5)
                </button>
              )}
            </div>
            <p className="text-xs text-neutral-500">
              Checkout and rental booking will be enabled in the next slices.
            </p>
          </div>
        </div>
      </section>

      {/* Verified Buyer Reviews */}
      <section className="space-y-5 border-t border-emerald-900/15 pt-8">
        <div>
          <h2 className="text-xl font-semibold text-emerald-950">
            Verified Reviews ({reviews.length})
          </h2>
          <p className="text-sm text-neutral-600">
            Feedback from customers who purchased this piece.
          </p>
        </div>

        {reviews.length === 0 ? (
          <div className="rounded-lg border border-dashed border-neutral-300 bg-white p-6 text-center text-sm text-neutral-600">
            No reviews yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {reviews.map((review) => {
              return (
                <article
                  key={review.id}
                  className="space-y-3 rounded-xl border border-emerald-900/10 bg-white p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-amber-600">
                      Rating: {review.starRating}/5
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                      Verified Buyer
                    </span>
                  </div>

                  {review.reviewCommentText && (
                    <p className="text-sm leading-relaxed text-neutral-700">
                      {review.reviewCommentText}
                    </p>
                  )}

                  {review.reviewPhotoKey && (
                    <Image
                      src={review.reviewPhotoKey}
                      alt="Customer review photo"
                      width={320}
                      height={320}
                      className="h-36 w-36 rounded-lg border border-neutral-200 object-cover"
                    />
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
