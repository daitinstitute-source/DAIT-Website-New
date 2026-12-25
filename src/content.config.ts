/**
 * content.config.ts — Astro content collections (loader API).
 * Programs are MDX + Zod. Blog/placements/faculty collections come later
 * (directories reserved so structure scales from day 1).
 */
import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const programs = defineCollection({
  loader: glob({ pattern: "**/*.mdx", base: "./src/content/programs" }),
  schema: z.object({
    title: z.string(),
    tagline: z.string(),
    /**
     * Search metadata, separate from the visible copy.
     *
     * `title` and `tagline` are written for the person reading the page; a meta
     * title and description are written for a search result. Making one string
     * do both jobs means the page reads like an advert or the SERP entry
     * carries no keywords. These three let a program be tuned for search
     * WITHOUT a word of on-page copy changing.
     *
     * All optional — a program that sets none keeps the generated defaults in
     * src/pages/programs/[slug].astro, so existing programs are untouched.
     *
     * seoTitle:       <=60 characters. Google truncates around there, and the
     *                 on-page audit (scripts/onpage.mjs) fails anything longer.
     *                 Measure the characters a reader sees: "&" is one, not
     *                 the five of "&amp;".
     * seoDescription: 120-160 characters, and it must contain the primary
     *                 keyword. Shorter than 120 wastes the slot; longer than
     *                 160 is cut mid-sentence.
     * keywords:       the <meta name="keywords"> tag. Google has ignored this
     *                 since 2009 — it is kept because it costs nothing and a
     *                 couple of smaller engines still read it. Do NOT treat it
     *                 as the place where keyword work happens.
     *
     *                 keywords[0] is special by convention: it is the page's
     *                 declared PRIMARY target, and the on-page audit scores
     *                 the page against it. It must be the phrase the URL was
     *                 built for. /software-development-course-sambhaji-nagar/
     *                 once declared the Aurangabad variant first and scored 75
     *                 for it, because the audit then measured the page against
     *                 a city its own slug, H1 and canonical do not name.
     */
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
    keywords: z.array(z.string()).default([]),
    area: z.enum([
      "software-development",
      "data-ai",
      "cloud-devops-security",
      "digital-marketing",
    ]),
    // Optional: some programs are deliberately published without a stated
    // length. Every render site guards on it — see ProgramCard, BatchEnrollment,
    // SyllabusTracks, ProgramAudienceToggle and Brochure.
    duration: z.string().optional(), // "6 months"
    mode: z.array(z.enum(["classroom", "online", "hybrid"])),
    level: z.enum(["beginner", "intermediate", "advanced"]),
    audience: z.array(z.enum(["graduates", "working-professionals"])),
    batchOptions: z.array(z.string()), // ["Weekday (Mon–Fri)", "Weekend (Sat–Sun)"]
    fee: z.string().optional(), // display string; omit -> "Contact for fees"
    nextBatchDate: z.coerce.date().optional(),
    highlights: z.array(z.string()), // 4–6 bullets for cards
    tools: z.array(z.string()), // tech/tool names — Simple Icons on detail page
    syllabus: z.array(
      z.object({ module: z.string(), topics: z.array(z.string()) }),
    ),
    // Optional ADVANCED track for working professionals (upskill/career-switch).
    // When present, the program page's audience toggle swaps the curriculum to this.
    // The top-level `syllabus` is the Foundation track (freshers/beginners).
    professionalTrack: z
      .object({
        tagline: z.string().optional(),
        duration: z.string().optional(), // advanced track often differs from foundation
        fee: z.string().optional(), // advanced track priced separately
        syllabus: z.array(
          z.object({ module: z.string(), topics: z.array(z.string()) }),
        ),
        workSkills: z.array(z.string()).default([]), // day-to-day, apply-at-work skills
        tools: z.array(z.string()).default([]), // advanced tools on top of the base set
      })
      .optional(),
    // Admissions info (upGrad-style "who can join"). Optional — omit to hide the section.
    eligibility: z.array(z.string()).default([]), // ["Any graduate / final-year student", ...]
    prerequisites: z.array(z.string()).default([]), // ["No coding background required", ...]
    batchSize: z.string().optional(), // "Max 20 learners per batch"
    outcomes: z.array(z.string()), // concrete job roles / skills
    certification: z.string().optional(),
    /**
     * Alt text for the program photo in the "How you'll learn" band
     * (public/images/programs/<slug>.jpg — path by convention, like the
     * hero backdrop in src/assets/hero/<slug>.jpg).
     *
     * Write what is actually IN the photo. The course name and the city
     * belong here only because a true description of a photo on this page
     * naturally contains them — if the photo is ever swapped, rewrite this
     * with it. Alt text that describes nothing is alt stuffing, and the
     * hero backdrop deliberately has none: it sits behind a dark scrim
     * with the H1 on top, so it is decoration, not content.
     */
    imageAlt: z.string().optional(),
    faqs: z
      .array(z.object({ q: z.string(), a: z.string() }))
      .default([]),
    faculty: z.array(z.object({
      name: z.string(),
      role: z.string(),
      experience: z.string(),
      expertise: z.array(z.string()),
      linkedinUrl: z.string().optional(),
    })).default([]),
    testimonials: z.array(z.object({
      name: z.string(),
      jobTitle: z.string(),
      company: z.string(),
      quote: z.string(),
      rating: z.number().min(1).max(5).default(5),
      salaryHike: z.string().optional(), // e.g., "40% salary hike"
    })).default([]),
    whyDAIT: z.array(z.object({
      title: z.string(),
      description: z.string(),
      icon: z.string(), // lucide icon name
    })).default([]),
    /**
     * The roles this program leads to, as a slider of real job descriptions.
     *
     * This replaced a list of salary bands. A band like "₹4–7 LPA" told a
     * prospective student almost nothing useful, needed a disclaimer under it
     * every time, and dated badly — while what people actually want to know is
     * what the job IS and whether they would like doing it.
     *
     * Describe the role as it exists in the market. Do not imply DAIT places
     * anyone into it: that claim lives nowhere on this site.
     */
    jobRoles: z.array(z.object({
      title: z.string(),
      /** One or two sentences: what this person actually does. */
      summary: z.string(),
      /** 3-4 concrete day-to-day tasks. */
      responsibilities: z.array(z.string()).default([]),
      /** Tools used in the job, which should overlap what the course teaches. */
      tools: z.array(z.string()).default([]),
      /** Who hires for it locally, e.g. "IT services firms, agencies, in-house teams". */
      hires: z.string().optional(),
      /** Where it sits on a career path, e.g. "Common first role". */
      level: z.string().optional(),
      icon: z.string().optional(), // lucide name; falls back to a briefcase
    })).default([]),
    careerOutcomes: z.array(z.object({
      category: z.string(), // "Skills Mastered", "Where This Leads"
      items: z.array(z.string()),
      note: z.string().optional(), // optional source/disclaimer line
    })).default([]),
    /**
     * Per-program section headings.
     *
     * The section components ship generic headings ("Is this program right for
     * you?") because they are shared by every program. A page competing on a
     * local search term wants its own words in those H2s instead. Any key left
     * out keeps the component's built-in heading, so this is purely additive
     * and never affects the other program pages.
     *
     * Mark the accent-coloured phrase with {kw}...{/kw} — see src/lib/headings.ts.
     */
    headings: z
      .object({
        syllabus: z.string().optional(),       // "Pick the track that fits you"
        eligibility: z.string().optional(),    // "Is this program right for you?"
        jobRoles: z.string().optional(),       // "Roles this program opens up"
        outcomes: z.string().optional(),       // "What you can achieve"
        careerSupport: z.string().optional(),  // "360° career support"
        whyDAIT: z.string().optional(),        // "How we train differently"
        comparison: z.string().optional(),     // "What makes this program stand out?"
        howYouLearn: z.string().optional(),    // "Learn by building, not just watching"
        foundingCohort: z.string().optional(), // "No recycled testimonials..."
        journey: z.string().optional(),        // "From first question to first project"
        batches: z.string().optional(),        // "Pick a schedule that fits your week"
        visit: z.string().optional(),          // "Visit our centre in Sambhaji Nagar"
        faq: z.string().optional(),            // "Got questions? We have answers."
        otherCourses: z.string().optional(),   // "Explore other courses"
        finalCta: z.string().optional(),       // "Ready to launch your ... career?"
      })
      .default({}),
    featured: z.boolean().default(false), // shown on homepage
    order: z.number().default(99),
    draft: z.boolean().default(false),
  }),
});

const blog = defineCollection({
  loader: glob({ pattern: "**/*.mdx", base: "./src/content/blog" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    publishDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    author: z.string().default("DAIT Institute"),
    category: z.string().default("Career Guide"),
    tags: z.array(z.string()).default([]),
    readMinutes: z.number().default(5),
    // "In 30 seconds" box at the top of the article. Each line must stand on
    // its own with its own numbers — a skimmer who reads only this box should
    // leave with the post's actual answer, and an answer engine quoting the
    // box should quote something true without the surrounding paragraphs.
    // Inline HTML is allowed (<strong>) because the box renders it.
    takeaways: z.array(z.string()).default([]),
    // Optional cover photo (public path, e.g. /images/blog/<slug>.jpg). Falls back
    // to a branded gradient banner when absent — drop a real photo in to humanise.
    image: z.string().optional(),
    imageAlt: z.string().optional(),
    // Optional Q&A block. Rendered at the end of the post AND emitted as
    // FAQPage JSON-LD, which is what earns the expandable FAQ rich result
    // in Google. Keep answers self-contained — Google strips markup.
    faqs: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
    draft: z.boolean().default(false),
  }),
});

/**
 * Consulting services that have their own landing page.
 *
 * Slugs carry the city, like the course pages, because the owner has
 * confirmed the practice serves Chhatrapati Sambhajinagar (still widely
 * searched as Aurangabad) and the surrounding area only for now. The schema
 * agrees: areaServed comes from localAreaServed() in data/seo-defaults.ts,
 * shared with the LocalBusiness node.
 *
 * A service lives EITHER here or in the `consultingServices` array in
 * src/data/consulting.ts, never both, or the hub renders it twice. Growth
 * services are still in the array; the technology practice lives here.
 */
const consulting = defineCollection({
  loader: glob({ pattern: "**/*.mdx", base: "./src/content/consulting" }),
  schema: z.object({
    title: z.string(),
    /** Hub card summary and the page's opening line. */
    tagline: z.string(),
    icon: z.string(),
    /**
     * Which practice this belongs to. Growth work the founder delivers
     * personally; technology work is advisory with a partner implementing.
     * The hub groups by this, and the nav menu splits on it.
     */
    category: z.enum(["growth", "technology"]).default("technology"),
    /** Rendered with stronger visual prominence on the hub. */
    flagship: z.boolean().default(false),
    /**
     * Where DAIT stops. REQUIRED, not optional: every one of these services is
     * something an enterprise buyer will assume is delivered in-house unless
     * the page says otherwise, and the whole page's credibility rests on it.
     */
    boundary: z.string(),
    /** Bullets for the hub card. */
    points: z.array(z.string()),
    /**
     * The primary CTA wording. A CTA that names the outcome converts better
     * than "Book a consultation", and the natural first step genuinely differs
     * per service — a readiness assessment is not a workshop. Falls back to a
     * generic ask so a new service is never missing a button.
     */
    ctaLabel: z.string().optional(),
    /**
     * Platforms and tools this service advises ON — not tools DAIT implements
     * with. The distinction is the whole practice, so the renderer
     * (PlatformWall.astro) says we "assess, compare and design around" these
     * and that your team or your partner builds on them. It must keep saying
     * something to that effect.
     *
     * It must also never call them partnerships. The page's independence
     * section states we hold no reseller margin and no partner tier, and a
     * logo wall captioned otherwise would contradict the strongest trust
     * claim on the page.
     *
     * Only list what a buyer of THIS service would genuinely be choosing
     * between. A catalogue is worse than a short list — SAP on a
     * demand-generation page is a claim a prospect catches in the first call.
     */
    technologies: z.array(z.string()).default([]),

    // ---- search metadata, kept apart from the visible copy (as programs do)
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
    keywords: z.array(z.string()).default([]),
    /**
     * The page headline. `title` is a nav and card label — "B2B Growth
     * Strategy & Advisory" — which is the wrong thing for an H1: it names the
     * service the way we file it, not the way a buyer searches for it. The
     * program pages have always had the searched phrase in the H1 ("Cloud
     * Computing Course in Sambhaji Nagar") and the consulting pages did not,
     * which is most of why they scored 40s against the programs' 96.
     * Falls back to `title`.
     */
    h1: z.string().optional(),
    /**
     * The FAQ section's H2, split in two so the accent half keeps the site's
     * two-tone heading pattern.
     *
     * This exists for one reason: it is the only subheading on the page that
     * can carry the service's target phrase. Every other H2 and H3 here is
     * either structural ("Who this is for") or authored per-service about
     * something else, so without this the phrase appears in the H1 and then
     * nowhere again in 1,500 words. Falls back to the generic heading.
     */
    faqHeading: z.object({ lead: z.string(), accent: z.string() }).optional(),

    // ---- detail page
    /**
     * The productised first engagement: a fixed-scope, fixed-duration piece of
     * work a buyer can say yes to without committing to a programme.
     *
     * This exists because "book a consultation" asks a senior buyer to agree to
     * something undefined. A named two-week review with a listed deliverable is
     * easier to approve, not harder, because they can see exactly what they get
     * and where it ends. Boutique and fractional firms converge on this shape:
     * a short paid diagnostic first, implementation scoped afterwards from what
     * the diagnostic found.
     *
     * `price` is optional on purpose. With no price the section asks for a
     * scope and quote instead, so a service can ship before pricing is settled.
     */
    diagnostic: z
      .object({
        name: z.string(),
        duration: z.string(),
        price: z.string().optional(),
        summary: z.string(),
        /** The artefacts handed over at the end. */
        youGet: z.array(z.string()),
        /** Honest demand on the client's calendar — buyers ask this first. */
        yourTime: z.string(),
      })
      .optional(),
    /**
     * Per-page photography. Every service page carries its own frames, so the
     * set never reads as one stock pack reused across the practice and the
     * hero backdrop matches the work the page is actually about.
     *
     * `hero` is a wide shot sat behind the dark hero at low opacity. It is
     * decoration, so it renders with an empty alt and aria-hidden — a backdrop
     * a screen reader announces is noise, not information.
     *
     * `inline` sits in a content column and IS content, so its alt is
     * required by the type.
     *
     * Alt text describes the frame and nothing else. These are licensed stock
     * photographs; saying or implying the people are DAIT's staff, consultants
     * or clients would be untrue, and the Pexels licence separately forbids
     * implying endorsement by people shown in the imagery. See
     * IMAGE-CREDITS.md, which records that constraint with the credits.
     */
    images: z
      .object({
        hero: z.string().optional(),
        inline: z
          .object({
            src: z.string(),
            alt: z.string(),
            /** Drives the aspect box it is cropped into on the page. */
            shape: z.enum(["wide", "portrait"]).default("wide"),
          })
          .optional(),
      })
      .optional(),
    /** The situation a buyer is in when they look for this. */
    heroIntro: z.string(),
    /** Problems DAIT gets called in for — the page's qualifying section. */
    problems: z.array(z.object({ title: z.string(), body: z.string() })).default([]),
    /** How an engagement actually runs, in order. */
    engagement: z.array(z.object({ title: z.string(), body: z.string() })).default([]),
    /** What the client is left holding at the end. */
    deliverables: z.array(z.string()).default([]),
    /** Who this suits — and, where useful, who it does not. */
    forWho: z.array(z.string()).default([]),
    /** Rendered on the page AND emitted as FAQPage JSON-LD. */
    faqs: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
    order: z.number().default(99),
    draft: z.boolean().default(false),
  }),
});

export const collections = { programs, blog, consulting };
