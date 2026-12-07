/**
 * The year that SEO copy advertises, resolved at build time.
 *
 * Blog titles like "How to Become a Data Analyst in 2026" earn clicks, because
 * that is how people search for a guide. Hard-coding the number means someone
 * has to remember every January, and nobody does — the post then advertises a
 * stale year in the search result, which reads worse than no year at all.
 *
 * So the copy stores a {year} token and this resolves it:
 *
 *   title: "How to Become a Data Analyst in {year}: A Step-by-Step Guide"
 *
 * IMPORTANT — this is a STATIC site. The token is substituted when the site is
 * built, not when a visitor loads the page, so the year only moves forward on
 * the next deploy. A scheduled rebuild keeps it honest; see
 * .github/workflows/refresh-seo-year.yml. Without that rebuild the pages keep
 * whichever year was current at the last deploy.
 */

/**
 * Month (0-indexed) from which the copy starts advertising NEXT year.
 * 10 = November. People start searching "<topic> 2027" well before January, so
 * flipping early wins the run-up; flipping late loses it. Set to 11 for
 * December if November feels too early.
 */
const ROLL_OVER_MONTH = 10;

/** The year SEO copy should show right now. */
export function seoYear(now: Date = new Date()): number {
  return now.getMonth() >= ROLL_OVER_MONTH ? now.getFullYear() + 1 : now.getFullYear();
}

/**
 * Replace year tokens in author copy.
 *   {year}    -> 2027
 *   {year-1}  -> 2026   (for "up from {year-1}" style lines)
 * Text with no token is returned untouched, so this is safe to call on
 * everything.
 */
export function withYear(text: string, now: Date = new Date()): string {
  const y = seoYear(now);
  return text.replace(/\{year-1\}/g, String(y - 1)).replace(/\{year\}/g, String(y));
}

/**
 * Resolve the tokens in one blog entry's title and description.
 *
 * Done here rather than in the collection schema on purpose: a Zod transform
 * runs when the content layer parses a file, and Astro caches that parse
 * between builds, so a cached entry could keep last year's number even after a
 * rebuild. Resolving at render time cannot go stale.
 */
export function resolvePostCopy<
  T extends { data: { title: string; description: string } },
>(post: T, now: Date = new Date()): T {
  const { title, description } = post.data;
  if (!title.includes("{year") && !description.includes("{year")) return post;
  return {
    ...post,
    data: { ...post.data, title: withYear(title, now), description: withYear(description, now) },
  };
}

/** Resolve a whole list of posts. */
export function resolvePosts<
  T extends { data: { title: string; description: string } },
>(posts: T[], now: Date = new Date()): T[] {
  return posts.map((p) => resolvePostCopy(p, now));
}
