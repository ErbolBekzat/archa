import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-5xl font-semibold text-stone-300">404</p>
      <p className="text-stone-600">Страница не найдена · Барак табылган жок</p>
      <Link href="/" className="text-sm text-emerald-800 underline">Archa</Link>
    </div>
  );
}
