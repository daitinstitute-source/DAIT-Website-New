/**
 * On-page SEO audit of every live page.
 *
 *   npm run audit:onpage                      # audits the live sitemap
 *   AUDIT_HOST=http://localhost:4321 \
 *   AUDIT_URLS=scripts/onpage-urls.txt \
 *     node scripts/onpage.mjs                 # audits a local dev server
 *
 * This is NOT a Rank Math score. Rank Math is a WordPress plugin and this site
 * is Astro, so no such number exists for it. These are the same underlying
 * checks, implemented here and weighted explicitly, so the number is
 * reproducible and every point traces to a named test. Writes a per-check
 * report to onpage-report.json beside wherever it is run.
 *
 * THE FOCUS KEYWORD comes from the page's own <meta name="keywords">. Of that
 * list the entry with the best word overlap against the title and H1 wins,
 * which approximates what a human would nominate; ties go to list order, so
 * keywords[0] is effectively the page's declared primary target. See the note
 * in src/content.config.ts — a page that declares a phrase its own URL and H1
 * do not contain will score badly, and should.
 *
 * TWO CHECKS ARE EXPECTED TO FAIL on good pages, and that is fine:
 *   · "Keyword density 0.5-2.5%" counts exact-phrase occurrences over total
 *     words. A six-word local phrase ("digital marketing course in Sambhaji
 *     Nagar") would need ~19 repetitions in a 3,800-word page to reach 0.5%,
 *     which is keyword stuffing. Google has no density threshold. Ignore it.
 *   · "Keyword in image alt" cannot pass on a page with no content image, only
 *     logos. Adding a photo for the sake of an alt attribute is not a reason
 *     to add a photo.
 * Losing both still leaves 92/100, so they are never worth chasing.
 */

const HOST = process.env.AUDIT_HOST || "https://www.daitinstitute.com";

/** Decode the entities Astro emits, so lengths count the characters a searcher
 *  sees — "&" is one character, not the five of "&amp;". */
const decode = (s) =>
  (s || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&nbsp;/g, " ")
    .replace(/&hellip;/g, "…");

const text = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

/** "&" normalises to "and": a title writes "AI & ML", a searcher types "and". */
const norm = (s) =>
  s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Stopwords are dropped from a focus keyword before matching, as Rank Math
 *  does: a slug never contains "and" or "in", so leaving them in would fail
 *  every URL check for no reason. */
const STOP = new Set(
  "a an and are as at be by for from in is it of on or the to with your you".split(" "),
);
const kwWords = (kw) =>
  norm(kw)
    .split(" ")
    .filter((w) => w.length > 2 && !STOP.has(w));

/** Loose containment: every significant keyword word present, in order. */
function hasKeyword(haystack, kw) {
  if (!kw) return false;
  const h = norm(haystack);
  if (h.includes(norm(kw))) return true;
  const words = kwWords(kw);
  if (!words.length) return false;
  let i = 0;
  for (const w of words) {
    const at = h.indexOf(w, i);
    if (at === -1) return false;
    i = at + w.length;
  }
  return true;
}

function countOccurrences(haystack, kw) {
  const h = norm(haystack);
  const k = norm(kw);
  if (!k) return 0;
  let n = 0;
  let i = h.indexOf(k);
  while (i !== -1) {
    n++;
    i = h.indexOf(k, i + k.length);
  }
  return n;
}

async function audit(url) {
  const r = await fetch(url + "?cb=" + Date.now(), { cache: "no-store" });
  const html = await r.text();

  const title = decode((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]?.trim() || "");
  const desc = decode((html.match(/<meta name="description" content="([^"]*)"/i) || [])[1] || "");
  const kwMeta = (html.match(/<meta name="keywords" content="([^"]*)"/i) || [])[1] || "";
  const kwList = kwMeta.split(",").map((k) => k.trim()).filter(Boolean);
  const canonical = (html.match(/<link rel="canonical" href="([^"]*)"/i) || [])[1] || "";

  const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => text(m[1]));
  const h2s = [...html.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)].map((m) => text(m[1]));

  // Focus keyword: the declared entry that best matches the title and H1.
  // Ties keep list order, so keywords[0] wins unless it fits worse than a
  // sibling — which is itself worth knowing.
  const hay = norm(title + " " + h1s.join(" "));
  const fit = (k) => {
    const t = kwWords(k);
    return t.filter((w) => hay.includes(w)).length / Math.max(1, t.length);
  };
  const kw = kwList.slice().sort((a, b) => fit(b) - fit(a))[0] || "";

  // A decorative image is CORRECTLY marked with an empty alt, and Astro
  // serialises alt="" as the bare attribute `alt` — both count as present.
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const imgsWithAlt = imgs.filter((t) => /\balt(=|[\s>])/i.test(t));
  const altText = imgs.map((t) => (t.match(/alt="([^"]*)"/i) || [])[1] || "").join(" ");

  const links = [...html.matchAll(/<a\b[^>]*href="([^"]+)"/gi)].map((m) => m[1]);
  const internal = links.filter((h) => h.startsWith("/") || h.startsWith(HOST)).length;
  const external = links.filter((h) => /^https?:\/\//i.test(h) && !h.startsWith(HOST)).length;

  const body = text(html);
  const words = body.split(" ").filter(Boolean).length;
  const first10 = body.split(" ").slice(0, Math.max(60, Math.round(words * 0.1))).join(" ");
  const density = words ? (countOccurrences(body, kw) / words) * 100 : 0;

  const schemas = [...html.matchAll(/"@type":"([A-Za-z]+)"/g)].map((m) => m[1]);
  const path = new URL(url).pathname;

  const C = [];
  const add = (id, weight, pass, detail) => C.push({ id, weight, pass, detail });

  // Word order is meaningless in a slug — "business-consulting/b2b-growth-
  // strategy" does contain "b2b growth strategy consulting" — so match
  // unordered here, and only here.
  const slugWords = norm(path.replace(/[-/]/g, " "));
  const inUrl = kw ? kwWords(kw).every((w) => slugWords.includes(w)) : false;

  const firstWord = kwWords(kw)[0] ?? "";
  const startAt = firstWord ? norm(title).indexOf(firstWord) : -1;

  add("Title exists", 5, !!title, title ? `${title.length} chars` : "MISSING");
  add("Title <= 60 chars", 5, title.length > 0 && title.length <= 60, `${title.length}`);
  add("Keyword in title", 8, hasKeyword(title, kw), kw || "no keyword set");
  add("Keyword near title start", 3, startAt >= 0 && startAt <= 25, firstWord ? String(startAt) : "");
  add("Meta description exists", 5, !!desc, desc ? `${desc.length} chars` : "MISSING");
  add("Description 120-160 chars", 5, desc.length >= 120 && desc.length <= 160, `${desc.length}`);
  add("Keyword in description", 8, hasKeyword(desc, kw), "");
  add("Keyword in URL", 6, inUrl, path);
  add("Exactly one H1", 6, h1s.length === 1, `${h1s.length} found`);
  add("Keyword in H1", 8, h1s.some((h) => hasKeyword(h, kw)), h1s[0]?.slice(0, 50) || "");
  add("Keyword in a subheading", 6, h2s.some((h) => hasKeyword(h, kw)), `${h2s.length} H2/H3`);
  add("Keyword in first 10%", 6, hasKeyword(first10, kw), "");
  add("Keyword density 0.5-2.5%", 4, density >= 0.5 && density <= 2.5, `${density.toFixed(2)}%`);
  add("Content >= 600 words", 6, words >= 600, `${words} words`);
  add("Canonical present", 4, !!canonical, "");
  add("Canonical self-referencing", 3, canonical === url, canonical === url ? "" : canonical);
  add("Has images", 3, imgs.length > 0, `${imgs.length} imgs`);
  add("All images have alt", 4, imgs.length > 0 && imgs.length === imgsWithAlt.length, `${imgsWithAlt.length}/${imgs.length}`);
  add("Keyword in image alt", 5, hasKeyword(altText, kw), "");
  add("Internal links >= 3", 4, internal >= 3, `${internal}`);
  add("External link present", 2, external > 0, `${external}`);
  add("Structured data", 4, schemas.length > 0, [...new Set(schemas)].join(","));

  const max = C.reduce((a, c) => a + c.weight, 0);
  const got = C.reduce((a, c) => a + (c.pass ? c.weight : 0), 0);
  return { url, path, status: r.status, kw, score: Math.round((got / max) * 100), checks: C, words, title, desc };
}

// The dev server has no sitemap (@astrojs/sitemap writes it at build time), so
// a local run takes its URL list from a file of paths, one per line.
let urls;
if (process.env.AUDIT_URLS) {
  const { readFileSync } = await import("node:fs");
  urls = readFileSync(process.env.AUDIT_URLS, "utf8")
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter((p) => p && !p.startsWith("#"))
    .map((p) => HOST + p);
} else {
  const sm = await (await fetch(HOST + "/sitemap-0.xml")).text();
  urls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

const results = [];
for (const u of urls) results.push(await audit(u));
results.sort((a, b) => a.score - b.score);

console.log(`\nON-PAGE AUDIT — ${results.length} pages\n`);
console.log("score  words  keyword                                   page");
console.log("-".repeat(104));
for (const r of results) {
  console.log(
    String(r.score).padStart(4) +
      "  " + String(r.words).padStart(6) +
      "  " + (r.kw || "(none)").slice(0, 40).padEnd(40) +
      "  " + r.path,
  );
}
console.log("\naverage " + Math.round(results.reduce((a, r) => a + r.score, 0) / results.length) + "\n");

const fails = {};
for (const r of results) for (const c of r.checks) if (!c.pass) fails[c.id] = (fails[c.id] || 0) + 1;
console.log("MOST COMMON FAILURES");
for (const [id, n] of Object.entries(fails).sort((a, b) => b[1] - a[1])) {
  console.log("  " + String(n).padStart(3) + "/" + results.length + "  " + id);
}

const { writeFileSync } = await import("node:fs");
writeFileSync("onpage-report.json", JSON.stringify(results, null, 2));
console.log("\nfull per-check detail -> onpage-report.json");
