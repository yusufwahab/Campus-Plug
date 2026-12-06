import { WaitlistForm } from "./WaitlistForm";

/** Pre-launch teaser. `?src=` (for example from a flyer's QR code) is saved with the sign-up. */
export default async function WaitlistPage({ searchParams }: { searchParams: Promise<{ src?: string | string[] }> }) {
  const { src } = await searchParams;
  const source = (Array.isArray(src) ? src[0] : src) ?? "";

  return (
    <main
      id="main"
      className="relative grid min-h-dvh place-items-center overflow-hidden px-6 py-12 font-sans"
      style={{ background: "radial-gradient(ellipse 70% 55% at 50% 48%, rgba(200,244,90,0.20) 0%, rgba(200,244,90,0.07) 45%, rgba(200,244,90,0) 75%)" }}
    >
      <div className="relative w-full max-w-md space-y-8 text-center">
        <div className="space-y-4">
          <h1 className="font-sans text-5xl font-extrabold leading-[1.05] tracking-tight md:text-7xl">You found it.</h1>
          <p className="text-lg text-[#F4F6F1]/85">Something new is coming to UNILAG. Be the first to know.</p>
        </div>
        <WaitlistForm source={source.slice(0, 60)} />
      </div>
    </main>
  );
}
