import Image from "next/image";
import Link from "next/link";

/** The Kampus Trade app icon (rounded green square with the lime mark). It reads clearly on light and dark backgrounds. */
export function LogoMark({ className = "size-9" }: { className?: string }) {
  return <Image src="/brand/icon-96.png" alt="" width={96} height={96} priority className={`${className} rounded-[11px]`} />;
}

/** `compact` hides the name on tablet widths only, where the top bar is crowded. */
export function Logo({ href = "/", tone = "dark", compact = false }: { href?: string; tone?: "dark" | "light"; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-2" aria-label="Kampus Trade home">
      <LogoMark />
      <span className={`font-heading text-lg font-extrabold tracking-tight ${tone === "light" ? "text-white" : ""} ${compact ? "md:max-lg:hidden" : ""}`}>Kampus Trade</span>
    </Link>
  );
}
