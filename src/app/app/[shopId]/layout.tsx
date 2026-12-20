import { Suspense } from "react";
import { ShopShell } from "@/components/shop-context";

export default function ShopLayout({ children }: LayoutProps<"/app/[shopId]">) {
  return (
    <Suspense>
      <ShopShell>{children}</ShopShell>
    </Suspense>
  );
}
