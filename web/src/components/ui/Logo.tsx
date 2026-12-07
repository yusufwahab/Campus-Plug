import Image from "next/image";
import Link from "next/link";

/** The Kampus Trade app icon (rounded green square with the lime mark). It reads clearly on light and dark backgrounds. */
export function LogoMark({ className = "size-9" }: { className?: string }) {
  return <Image src="/brand/icon-96.png" alt="" width={96} height={96} priority className={`${className} rounded-[11px]`} />;
}

/** `compact` hides the name where the top bar is crowded: tablet widths, and very small phones under 360px. */
export function Logo({ href = "/", tone = "dark", compact = false }: { href?: string; tone?: "dark" | "light"; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex min-h-11 min-w-0 shrink-0 items-center gap-2" aria-label="Kampus Trade home">
      <LogoMark className="size-9 shrink-0" />
      <span className={`whitespace-nowrap font-heading text-lg font-extrabold tracking-tight ${tone === "light" ? "text-white" : ""} ${compact ? "max-[359px]:hidden md:max-lg:hidden" : ""}`}>Kampus Trade</span>
    </Link>
  );
}
