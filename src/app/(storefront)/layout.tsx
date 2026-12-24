import { CartDrawer } from "@/components/custome/storefront/cart-drawer";
import { CartProvider } from "@/lib/cart/cart-context";
import { getImageKitEndpoint } from "@/lib/storage/url";
import { ImageKitProvider } from "@imagekit/next";

interface StorefrontLayoutProps {
  children: React.ReactNode;
}

export default function StorefrontLayout({ children }: StorefrontLayoutProps) {
  const urlEndpoint = getImageKitEndpoint();

  return (
    <ImageKitProvider urlEndpoint={urlEndpoint}>
      <div className="min-h-screen bg-[#faf9f6] text-neutral-900">
        <CartProvider>
          {children}
          <CartDrawer />
        </CartProvider>
      </div>
    </ImageKitProvider>
  );
}
