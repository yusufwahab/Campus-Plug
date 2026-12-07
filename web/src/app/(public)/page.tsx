import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ListingRail } from "@/components/listing/ListingCard";
import { NearYou } from "@/components/listing/NearYou";
import { Section } from "@/components/listing/Section";
import { HomeHero } from "@/components/layout/HomeHero";
import { Intro } from "@/components/layout/Intro";
import { EmptyState } from "@/components/ui/States";
import { serverApiOrNull } from "@/lib/server-api";
import type { components } from "@/lib/api-schema";

// Rendered per visit (never baked in at build time), but categories and the feed come from a short data cache instead of
// waiting on the API and database every time.
export const dynamic = "force-dynamic";

type Category = components["schemas"]["CategoryOut"];
type Card = components["schemas"]["ListingCard"];
type Feed = { open_now: Card[]; new: Card[]; popular: Card[] };

export default async function HomePage() {
  const [categoryList, feedData] = await Promise.all([
    serverApiOrNull<Category[]>("/categories"),
    serverApiOrNull<Feed>("/home?campus=unilag", 30),
  ]);
  // If the API is down or still waking up, keep the page up and say so, instead of a full error page.
  const unavailable = categoryList === null || feedData === null;
  const categories = categoryList ?? [];
  const feed: Feed = feedData ?? { open_now: [], new: [], popular: [] };
  const empty = !feed.new.length;

  return (
    <div className="space-y-10">
      <Intro />
      <HomeHero />

      <nav aria-label="Categories" className="-mx-4 md:mx-0">
        <ul className="flex gap-2 overflow-x-auto px-4 pb-1 md:flex-wrap md:overflow-visible md:px-0 [scrollbar-width:none]">
          {categories.map((c) => (
            <li key={c.slug} className="shrink-0">
              <Link
                href={`/categories/${c.slug}`}
                className="inline-flex min-h-11 items-center rounded-full border border-line bg-white px-5 text-sm font-semibold transition hover:border-ink"
              >
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {unavailable ? (
        <EmptyState title="We could not load listings just now" body="The marketplace is taking a moment to respond. Refresh in a few seconds." action={{ label: "Try again", href: "/" }} />
      ) : empty ? (
        <EmptyState title="No listings yet" body="Be the first to list something on your campus." action={{ label: "Start selling", href: "/seller/start" }} />
      ) : (
        <>
          {feed.open_now.length > 0 && (
            <Section title="Open now" subtitle="Services you can book right now" href="/search?open_now=true">
              <ListingRail items={feed.open_now.slice(0, 5)} />
            </Section>
          )}
          <Section title="Near you" subtitle="Sellers closest to your hall" href="/search">
            <NearYou />
          </Section>
          <Section title="New listings" subtitle="Fresh from sellers on your campus" href="/search?sort=newest">
            <ListingRail items={feed.new.slice(0, 10)} />
          </Section>
          <Section title="Popular" subtitle="What other students are looking at" href="/search">
            <ListingRail items={feed.popular.slice(0, 5)} />
          </Section>
        </>
      )}

      <section className="flex flex-col gap-3 rounded-card border border-line bg-white p-5 md:flex-row md:items-center md:justify-between md:p-6">
        <div>
          <h2 className="text-lg font-extrabold">Can&apos;t find it? Ask for it.</h2>
          <p className="text-sm text-muted">Tell the campus what you need and sellers will message you.</p>
        </div>
        <Link href="/requests/new" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline underline-offset-4">
          Post a request
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
