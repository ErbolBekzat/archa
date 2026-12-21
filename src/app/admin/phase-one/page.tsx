import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { privatePreview } from "./private";
import Studio from "./studio";

export const metadata = {
  title: "Archa • Phase 1",
  robots: { index: false, follow: false },
};
async function PrivateStudio() {
  await connection();
  if (!privatePreview()) notFound();
  return <Studio />;
}
export default function Page() {
  return (
    <Suspense>
      <PrivateStudio />
    </Suspense>
  );
}
