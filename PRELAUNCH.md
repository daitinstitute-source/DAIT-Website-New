# PRELAUNCH — daitinstitute.com

**Target: Friday 11 December 2026.** Audited against the live site on 7 Dec 2026.

This replaces the audit section of `GO-LIVE.md`, which was written on 4 Nov and
measured URLs that no longer exist (`/programs/ai-ml-and-computer-vision/`).
`GO-LIVE.md` is still correct about *how* the four indexing blocks work — read
it for that — but the numbers and the open-items list here are the current ones.

Everything below is marked:

- **[BLOCKER]** — the site will not rank, or will rank wrongly, without it
- **[DO]** — should be done before Friday
- **[AFTER]** — first week after launch, not a launch gate
- **[DONE]** — verified on the live site, no action

---

## A. The launch switch itself

### A1. [BLOCKER] Flip the four indexing blocks

All four are still ON. The site is invisible to every crawler right now, by
design. Follow `GO-LIVE.md` §1 — the order matters and missing one either
leaves the site invisible or leaks it out early.

| # | File | Change |
|---|---|---|
| 1 | `public/robots.txt` | Swap in the LIVE block — **see A2, you must pick an option** |
| 2 | `src/config/site.ts` | `allowIndexing: false` → `true` |
| 3 | `vercel.json` | Delete the `X-Robots-Tag` entry from the `"/(.*)"` headers block. Keep the other five security headers and the four new `Cache-Control` blocks |
| 4 | `public/_headers` | Delete the file (Cloudflare-only, inert on Vercel, a landmine if the host ever changes) |

Switch 2 also turns GA4/GTM on — `allowIndexing` gates tracking as well as
indexing (`BaseLayout.astro:82`). So analytics starts collecting the moment you
launch, not before. That is intentional; it keeps pre-launch noise out of the
data.

### A2. [BLOCKER] Decide the AI-crawler policy

`public/robots.txt` now spells out two options at the bottom. You have to pick
one before swapping it in.

- **Option A (recommended)** — Google and Bing in, AI crawlers still blocked.
  This matches your standing instruction that the founder is not to be linked
  to DAIT by AI engines until you say so.
- **Option B** — everything in, including AI crawlers.

Option B is the better long-term SEO position, because the site teaches AEO/GEO
and being citable by AI answer engines is part of that story. But it is also
exactly how the founder's name would surface next to DAIT in an AI answer. Go
with A on Friday, revisit when the founder goes public.

### A3. [BLOCKER] Push to `main`

`origin/main` is **behind** `origin/dait-staging`. Production builds from
`main`, so three commits of work are not live:

```
5d298a3  keyword-rich H2s on the digital marketing page   <- origin/main is here
480488f  year removed from meta titles
f7f326b  {year} auto-rolls in blog titles
+ this commit (prelaunch fixes)
```

My push to `main` was refused by this session's permission classifier four
times. Run it yourself, or grant the permission:

```bash
git push origin main
```

Nothing below is live until this happens.

---

## B. Verified good — no action needed

Measured on the live site, 7 Dec 2026. 26 pages crawled from `sitemap-0.xml`.

| Check | Result |
|---|---|
| Pages returning 200 | 26 / 26 |
| Exactly one `<h1>` | 26 / 26 |
| Self-referencing canonical | **26 / 26** |
| Duplicate titles / descriptions / canonicals | none |
| Missing title / description / `og:image` | none |
| `lang` + `viewport` + Twitter card | 26 / 26 |
| Sitemap | `/sitemap-index.xml` → `/sitemap-0.xml`, 26 URLs |
| 404 handling | real 404 status + branded page |
| Security headers | HSTS, nosniff, Referrer-Policy, X-Frame-Options, Permissions-Policy |
| Brochure PDFs | outside `public/`, served only via `/api/brochure` — cannot be indexed, gating holds |

**The www/non-www canonical mismatch flagged in `GO-LIVE.md` §4 is fixed.**
Everything — canonicals, `og:url`, sitemap — is on `https://www.daitinstitute.com`,
which is the host that returns 200. Non-www 308-redirects to it. Nothing to do.

**Structured data** is present and correct: `EducationalOrganization` +
`LocalBusiness` sitewide, `Course` + `CourseInstance` + `BreadcrumbList` +
`FAQPage` on all five program pages, `BlogPosting` on posts, `Service` +
`OfferCatalog` on consulting, `ContactPage` on contact.

### Core Web Vitals (live, mobile 412×915, 4× CPU, 1.6 Mbps)

| Page | FCP | LCP | CLS | Long task |
|---|---|---|---|---|
| `/` | 880ms | 1664ms | 0 | 63ms |
| `/digital-marketing-course-sambhaji-nagar/` | 904ms | 1856ms | 0 | 181ms |
| `/software-development-course-sambhaji-nagar/` | 880ms | 1712ms | 0 | 149ms |
| `/programs/` | 816ms | 1032ms | 0 | 0ms |
| `/contact/` | 660ms | 1064ms | 0 | 108ms |
| `/blog/which-it-course-after-graduation/` | 872ms | 1912ms | 0 | 68ms |
| `/business-consulting/` | 864ms | 1040ms | 0 | 134ms |

All inside budget (LCP ≤2.5s, FCP ≤1.8s, CLS ≤0.1, long task ≤200ms). **CLS is
zero on every page**, which is the hardest of the three to get right.

Measure with a warm edge cache. A cold `x-vercel-cache: MISS` adds ~2s to FCP
and will make a page look like it fails — that is the CDN filling, not the site.

---

## C. Fixed in this commit

| Fix | What was wrong |
|---|---|
| 7 redirects removed from `vercel.json` | `/business-consulting/sap-consulting` and six siblings 301'd to pages that are `draft: true`, so every one landed on a **404**. Re-add them when those pages publish |
| `Cache-Control` added for `/images/*`, favicons, `robots.txt` | Everything in `public/` was served `max-age=0, must-revalidate` — revalidated on every page view. Hashed `/_astro/*` was already immutable; `public/` is not hashed, so it gets 1 day fresh + 7 days stale-while-revalidate |
| `robots.txt` LIVE block | Its `Sitemap:` line pointed at **non-www**, which 308-redirects. Now www, matching the canonicals |
| Blog posts opt out of the title suffix | `" \| DAIT Institute"` added 17 chars, pushing one title to **94 characters**. The brand was truncated away in results anyway while eating the words that earn the click |
| 4 titles + 6 descriptions shortened | Worst were a 94-char title and a 285-char description |

---

## D. [DO] Before Friday — only you can do these

### D1. Google Search Console
Add `https://www.daitinstitute.com` (the **www** property — match the
canonical). Submit `https://www.daitinstitute.com/sitemap-index.xml`. Request
indexing on the homepage, the five program pages and `/contact/`.

Do this **after** A1, or GSC will record the site as blocked and you will wait
for a recrawl.

### D2. Bing Webmaster Tools
Same property, same sitemap. Bing also feeds ChatGPT search. Five minutes.

### D3. Google Business Profile
The single biggest lever for "digital marketing course in Sambhaji Nagar", and
none of it is in this repo. Claim/verify the listing, set the primary category,
add photos, and use this NAP **byte-for-byte** — it must match the site:

> DAIT Institute, Ambedkar Chowk, Chikalthana, Sambhaji Nagar, Maharashtra 431007

If the GBP says "Chhatrapati Sambhajinagar" and the site says "Sambhaji Nagar",
pick one and change `src/config/site.ts` and every citation to match.

### D4. Centre coordinates
`src/config/site.ts` → `geo: undefined`. Open the centre's pin in Google Maps,
right-click, copy the lat/long, and set:

```ts
geo: { lat: 19.xxxxxx, lng: 75.xxxxxx },
```

It must match the GBP pin exactly — disagreeing location signals weaken a local
listing, which is why it was left blank rather than approximated. Strongest
remaining hyperlocal signal.

### D5. Decide on `src/pages/verify.astro`
It is **untracked**, so it will not deploy. It is a working public certificate
verification page for partner-college attendees. Either commit it or accept
that `/verify` 404s on launch day.

### D6. Do NOT commit `src/pages/design/`
Also untracked, and it must stay that way. It is an internal comparison page
that renders the five founder endorsements, which are hidden site-wide. Adding
it would publish them.

---

## E. [DO] Confirm these are still what you want at launch

Three deliberate suppressions are live. Launching with them on is fine — just
confirm it is intentional, because they change what a first-time visitor sees.

| Flag | State | Effect |
|---|---|---|
| `display.showFounder` | `false` | No founder anywhere: homepage, why-dait, program mentor block, consulting page and its `og:image`, leadership |
| `display.showLegalEntity` | `false` | "DAIT Education & Technologies Private Limited" hidden, including the privacy policy and the JSON-LD `legalName` |
| `display.showFees` / `showNextBatchDate` | `false` | No fees or batch dates on program pages |

### What hiding fees actually costs

Checked on the live digital marketing page: the word "fee"/"fees" appears **15
times**, but there is **no ₹ symbol and no number anywhere**. So the page is
already about fees — it just never answers the question.

Three possible costs, and only one of them is real:

1. **Rich results — no cost.** Google **deprecated Course info structured data
   in June 2025** and stopped reporting it in Search Console on 9 Sept 2025, so
   the `offers`/`price` block would not produce a rich result even if it were
   there. (Side note: the `CourseInstance` markup this site emits is for that
   retired feature. Harmless and still valid schema.org, but it is no longer
   earning anything in Google — do not spend time on it.)

2. **Organic relevance — real but modest.** For "digital marketing course fees
   in Sambhaji Nagar", a page that discusses fees without stating one partially
   matches the query. It can rank, but a competitor page showing a number
   answers the intent better.

3. **Click-through and bounce — the real cost.** Someone searching "fees" who
   lands on a page that says "book a counselling session to find out" usually
   goes back to the results. That bounce is a worse signal than never ranking.

### Why keeping them hidden is still defensible right now

- **The GST question is unresolved** — the fee system has no GST handling and
  you are waiting on your CA. Publishing "₹12,000" before you know whether that
  is inclusive or +18% is a consumer-facing price claim you may have to retract.
  **This alone justifies hiding fees through Friday.**
- The page already promises "early-cohort pricing" and "flexible payment
  options". A fixed public number undercuts the discretion a first batch needs.

### Recommendation

Launch Friday with fees hidden. Once the CA answers on GST, publish a **range**
rather than an exact figure — "from ₹12,000" with a clear line on what is
included and what is extra — and add a real answer to the existing "How do I
find out the fees" FAQ. That captures the query without surrendering pricing
flexibility. Set `showFees: true` only when the number is one you are willing to
be held to.

Current values sitting in frontmatter, unpublished: Digital Marketing ₹12,000 /
₹24,000, Data Analytics ₹16,000 / ₹26,000, Software Development ₹18,000 /
₹28,000. **Cloud and AI/ML have no fee set at all** — set them before flipping
the flag, or those two pages will differ from the other three.

---

## F. [AFTER] First week, not launch gates

- **OG image.** `site.ts` uses `dait-logo-stacked-light-960w.png` — a logo, not
  a 1200×630 social card. Links shared on WhatsApp and LinkedIn will look
  plain. `// TODO` is already in the file.
- **Digital marketing course photo.** `src/assets/hero/` has photos for software
  development and data analytics but not digital marketing. This is the one
  Rank Math check unmet on that page (keyword in image alt) and a real photo is
  the honest way to close it — the only alt-less image there is the decorative
  hero backdrop, and keyword-stuffing a decorative alt is the wrong fix.
- **`ANTHROPIC_API_KEY`** is unset in Vercel, so the chat widget does not render
  at all. Nothing is broken; set it when you want chat live.
- **Three blog slugs still end `-2026`** (`/blog/how-to-become-a-data-analyst-2026/`
  and two others) even though the titles now auto-roll the year. Renaming needs
  301s in `vercel.json`. Cheapest to do now while nothing is indexed — after
  launch it costs redirects and recrawl.
- **`VERCEL_DEPLOY_HOOK`** secret, so `.github/workflows/refresh-seo-year.yml`
  can rebuild monthly and actually move the `{year}` in blog titles forward.
  Without it, the year freezes at whatever the last deploy saw.
- **Reviews and citations.** JustDial, Sulekha, IndiaMART — same NAP as D3.
  Review volume, recency, and whether the text names the course and the city.
- **Remaining long meta.** Two titles at 61–64 chars and five descriptions at
  162–167. All within a few characters of the guideline; cosmetic.

---

## G. Verification script — run after flipping

```bash
# 1. no noindex meta anywhere
curl -s https://www.daitinstitute.com/ | grep -c 'content="noindex'      # expect 0

# 2. no server-level noindex
curl -sI https://www.daitinstitute.com/ | grep -i x-robots-tag           # expect nothing

# 3. robots.txt allows crawling and points at the www sitemap
curl -s https://www.daitinstitute.com/robots.txt | head -5

# 4. analytics came on with allowIndexing
curl -s https://www.daitinstitute.com/ | grep -o 'G-[A-Z0-9]*' | head -1

# 5. sitemap still resolves and every URL is www
curl -s https://www.daitinstitute.com/sitemap-0.xml | grep -c '<loc>https://www\.'   # expect 26

# 6. canonical equals the 200 URL, no redirect in between
curl -s https://www.daitinstitute.com/digital-marketing-course-sambhaji-nagar/ \
  | grep -o '<link rel="canonical"[^>]*>'
```

Then in Search Console, use **URL Inspection → Test live URL** on the homepage.
It must say "URL is available to Google". That is the single check that proves
the launch worked.
