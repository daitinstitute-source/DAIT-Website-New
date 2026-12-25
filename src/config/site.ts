/**
 * siteConfig — single source of truth for domain, contact info, centers, and
 * social links. Change these here, never inline in components.
 *
 * Fields marked `TODO:` are placeholders awaiting real facts (per BRAND rules,
 * we surface a TODO rather than invent). Search "TODO:" before launch.
 */

export interface Center {
  name: string;
  addressLines: string[];
  city: string;
  state: string;
  postalCode?: string;
  phone: string;
  mapUrl?: string; // Google Maps link/embed
  hours: string; // human display, e.g. "Mon–Sat · 9:00 AM – 6:00 PM"
  openingHours?: string; // schema.org format, e.g. "Mo-Sa 09:00-18:00"
  geo?: { lat: number; lng: number }; // exact centre coords → hyperlocal LocalBusiness schema
  /**
   * The city's former name. Chhatrapati Sambhajinagar was renamed from
   * Aurangabad in 2023 and most local search volume still uses the old name.
   * Emitted as an alternateName on the areaServed node so the entity resolves
   * to BOTH names — it never appears in visible copy.
   */
  alternateCityName?: string;
  /**
   * Localities the centre actually serves, for areaServed. These are entity
   * signals, not keyword padding: list only places a student would plausibly
   * travel from, or the node stops being credible.
   */
  serviceAreas?: string[];
}

export interface SocialLink {
  label: string;
  href: string;
  icon: string; // simple-icons name for astro-icon (e.g. "simple-icons:instagram")
}

/**
 * The canonical host, and it must be the one the server actually serves.
 *
 * This defaulted to the apex domain while Vercel 308s the apex to www, so
 * every canonical, og:url and sitemap entry pointed at a URL that immediately
 * redirected — no page had a self-referencing canonical, and Search Console
 * reports a sitemap of redirects.
 *
 * If PUBLIC_SITE_URL is set in the Vercel project it wins over this default,
 * so it has to say www too. The live canonical is the test: fetch any page
 * and the canonical must equal the URL that returns 200.
 */
const PUBLIC_SITE_URL =
  import.meta.env.PUBLIC_SITE_URL?.replace(/\/$/, "") ||
  "https://www.daitinstitute.com";

// Digits-only for wa.me links (no +, spaces, or dashes). India country code 91.
const WHATSAPP_NUMBER =
  import.meta.env.PUBLIC_WHATSAPP_NUMBER?.replace(/[^\d]/g, "") ||
  "918668893439";

/**
 * The "N+ years" legacy figure, used in copy on five surfaces. The owner set
 * it to 25 on 16 Dec 2026. Note that group.established is 1998, so the
 * arithmetic figure is 28 — "over 25 years" is still a true claim, just a
 * deliberately conservative one. Raise this number, do not lower it.
 *
 * It is a stored value rather than new Date().getFullYear() - established
 * because two pages computed the figure while three strings hardcoded 25,
 * and /why-dait showed "28+ years of trust" directly above "25+ years of
 * educating". Everything now reads this one constant:
 *   - the /why-dait hero H1, and the Vision & Mission band under it
 *   - the "Our legacy" H2 in LegacyGroup (homepage and /why-dait)
 *   - group.blurb, the paragraph directly below that H2
 *   - the brochure's closing line, English and Marathi
 */
const LEGACY_YEARS = 25;

export const siteConfig = {
  name: "DAIT Institute",
  legalName: "DAIT Education & Technologies Private Limited",
  shortName: "DAIT",
  url: PUBLIC_SITE_URL,

  // ✅ LIVE since 18 Dec 2026, on the owner's go-ahead. Search engines index the
  // site, and so do the AI answer engines: the crawler block came off later the
  // same day, once the endorsements were hidden and his name was nowhere on the
  // site. Turning this back to false does NOT re-hide the site on
  // its own: robots.txt and vercel.json were changed with it. See GO-LIVE.md.
  allowIndexing: true,

  /**
   * Search-engine ownership verification.
   *
   * These prove to Google and Bing that the domain is yours; they do NOT make
   * the site indexable and are unaffected by allowIndexing above. Both are
   * emitted only when set, so an empty value adds nothing to the page.
   *
   * ⚠️ The meta-tag method needs the crawler to FETCH the homepage, and the
   * live robots.txt currently answers "Disallow: /" to everyone. So this tag
   * cannot verify anything until go-live. Before then, verify with a DNS TXT
   * record instead — robots.txt has no say over DNS. Setting it now is still
   * worthwhile: it becomes the permanent proof the moment the site opens, and
   * it survives a DNS provider change.
   *
   * Set PUBLIC_GOOGLE_SITE_VERIFICATION / PUBLIC_BING_SITE_VERIFICATION in
   * Vercel (Production) to the token value ONLY — not the whole meta tag.
   */
  googleSiteVerification:
    import.meta.env.PUBLIC_GOOGLE_SITE_VERIFICATION ||
    "o3tqgTK8DD8nRSDVntVzgbIpOXhZTUqjSJtyRhd0hvc",
  bingSiteVerification: import.meta.env.PUBLIC_BING_SITE_VERIFICATION || "",

  tagline: "Industry-Aligned Training for AI & Tech Careers",
  description:
    "DAIT Institute — industry-aligned IT & AI training in Sambhaji Nagar. Practical, project-first programs in Software Development, Data Science & AI, Cloud/DevOps/Security, and Digital Marketing — led by an IIM-Raipur-trained founder, with real projects and placement support.",

  email: "info@daitinstitute.com",
  // Primary phone for click-to-call / schema (also the WhatsApp number).
  phone: "+91 86688 93439",

  // Statutory disclosure for the incorporated company. Rule 26 of the Companies
  // (Incorporation) Rules, 2014 requires a company that runs a website to publish
  // its name, registered office, CIN, telephone, email and the name of a person to
  // contact for queries or grievances on the landing page. The footer renders on
  // every page, so filling this satisfies it.
  //
  // The block only renders once `cin` is set — a half-filled statutory notice is
  // worse than none at all.
  //
  // TODO: copy these from the Certificate of Incorporation and have the CS or CA
  // confirm the exact wording before launch.
  legal: {
    cin: "", // e.g. "U85500MH2026PTC123456"
    /** Registered office exactly as on the CoI — may differ from the teaching centre. */
    registeredOffice: [] as string[],
    /** Named person for queries/grievances, as Rule 26 requires. */
    grievanceContact: "",
    /** Falls back to siteConfig.email when blank. */
    grievanceEmail: "",
  },
  // Admissions desk — the number printed on brochures for registering an enquiry.
  enquiryPhone: "+91 92848 80032",

  whatsapp: {
    number: WHATSAPP_NUMBER, // digits only, for wa.me
    defaultMessage:
      "Hi DAIT Institute, I'd like to know more about your programs.",
  },

  // Logo assets (in public/images/logo/). SVG = use everywhere.
  logo: {
    horizontalLight: "/images/logo/dait-logo-horizontal-light.svg", // for light bg
    horizontalDark: "/images/logo/dait-logo-horizontal-dark.svg", // for dark bg
    stackedLight: "/images/logo/dait-logo-stacked-light.svg",
    stackedDark: "/images/logo/dait-logo-stacked-dark.svg",
    icon: "/images/logo/dait-icon-master.png",
    ogImage: "/images/logo/dait-logo-stacked-light-960w.png", // TODO: replace with a purpose-built 1200x630 OG image
  },

  // Multi-center ready from day 1 (even with one entry).
  centers: [
    {
      name: "DAIT Institute — Sambhaji Nagar",
      // NAP: this string must match the Google Business Profile byte for byte,
      // and every citation (JustDial, Sulekha, IndiaMART) after it. Changing
      // the wording here means changing it everywhere, or the local signal
      // splits across two addresses.
      addressLines: ["Ambedkar Chowk", "Chikalthana"],
      city: "Sambhaji Nagar",
      state: "Maharashtra",
      postalCode: "431007",
      phone: "+91 86688 93439",
      /**
       * A Maps search for the exact NAP string above, rather than a share
       * link to a specific place. It is derived, so it cannot drift out of
       * sync with the address, and it needs nothing pasted in to start
       * working — a visitor clicking it gets directions today.
       *
       * Replace it with the Google Business Profile share link once that
       * profile is live: a link to the claimed place beats a search for its
       * address, because it lands on the listing with the reviews and hours.
       */
      mapUrl:
        "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(
          "DAIT Institute, Ambedkar Chowk, Chikalthana, Sambhaji Nagar, Maharashtra 431007",
        ),
      hours: "Mon–Sat · 9:00 AM – 6:00 PM",
      openingHours: "Mo-Sa 09:00-18:00",
      // TODO: exact centre coordinates (from the Google Maps pin) → strengthens
      // hyperlocal ranking.
      //
      // 30 seconds, and only you can do it: open the centre's pin in Google
      // Maps, right-click it, and the top item in the menu is the latitude and
      // longitude. Click to copy, then replace the line below with
      //   geo: { lat: 19.xxxxxx, lng: 75.xxxxxx },
      //
      // Still undefined on purpose. Published coordinates are a factual claim
      // about where the business physically sits: wrong ones are worse than
      // none, and they must match the Google Business Profile pin, because
      // disagreeing signals are what weaken a local listing. Looking up the
      // locality only gets within about a kilometre, which is not good enough
      // to assert.
      geo: undefined as { lat: number; lng: number } | undefined,
      alternateCityName: "Aurangabad",
      serviceAreas: [
        "Chikalthana",
        "CIDCO",
        "Garkheda",
        "Osmanpura",
        "Jalna Road",
        "Nirala Bazar",
        "Waluj",
        "Beed Bypass",
      ],
    },
  ] satisfies Center[],

  social: [
    { label: "LinkedIn", href: "https://www.linkedin.com/company/dait-institute/", icon: "simple-icons:linkedin" },
    // Add Instagram / YouTube / Facebook here once those profiles exist.
  ] satisfies SocialLink[],

  // Founder story — real credentials (no invented stats).
  founder: {
    name: "Amol G. Dhakne",
    role: "Founder & CMO, DAIT Institute",
    photo: "/images/founder.jpg",
    // The IIM credential — the marquee trust signal, surfaced site-wide via <IimBadge/>.
    iim: {
      school: "IIM Raipur",
      program: "Strategic CMO Programme",
      tag: "IIM Raipur Alumnus", // short label for badges
    },
    // Pull-quote for the founder section.
    quote:
      "The true value of AI is not replacing people — it's helping skilled people do better work, faster and smarter.",
    // Bio: industry-first, then the family legacy. <strong> is rendered via set:html
    // (trusted, in-repo content only).
    bio: [
      "DAIT Institute was founded by <strong>Amol G. Dhakne</strong>, a B2B marketing &amp; pre-sales leader with <strong>10+ years of industry experience</strong> building teams and go-to-market functions from scratch across the <strong>USA, Asia, Middle East and DACH</strong> (Switzerland, Germany, Austria) regions. He uses AI tools like <strong>Claude, ChatGPT and Gemini</strong> every single day — the exact practical workflows he now teaches at DAIT.",
      "He brings that experience home to a family that has educated Sambhaji Nagar since <strong>1998</strong>. An engineer with an <strong>MBA from Dr. Babasaheb Ambedkar Marathwada University (BAMU)</strong> and a <strong>Strategic CMO Programme from IIM Raipur</strong>, Amol is building DAIT as the family's newest institution — for IT, AI and digital careers.",
    ],
    // Credential cards (2×2). Grounded facts, no invented metrics.
    highlights: [
      {
        icon: "lucide:award",
        value: "IIM Raipur",
        label: "Chief Marketing Officer Programme",
      },
      {
        icon: "lucide:globe",
        value: "4 Global Regions",
        label: "USA · Asia · Middle East · DACH",
      },
      {
        icon: "lucide:briefcase-business",
        value: "10+ Years",
        label: "B2B marketing & pre-sales leader",
      },
      {
        icon: "lucide:sparkles",
        value: "AI-First",
        label: "Claude · ChatGPT · Gemini, daily",
      },
    ],
    // Domains the founder has worked across (industry-experience pills).
    domains: [
      "SaaS",
      "Cloud (Azure/GCP)",
      "AI & Data Analytics",
      "HubSpot",
      "Performance Marketing",
      "B2B GTM",
    ],
  },

  // The Dhakne Education Group — the family legacy that anchors DAIT's credibility.
  // Institution logos live in public/images/group/ ; leadership photos in
  // public/images/group/team/ . Missing files degrade to text / initials avatars.
  group: {
    name: "Dhakne Education Group",
    established: 1998,
    tagline: "Educating Sambhaji Nagar since 1998",
    /** See LEGACY_YEARS above — the single source for every year claim. */
    legacyYears: LEGACY_YEARS,
    // NOT RENDERED ANYWHERE. These were a logo grid in LegacyGroup until the
    // owner confirmed DAIT is a separate company and is not legally part of
    // these businesses — showing them as one group claimed a relationship that
    // does not exist. The family legacy is told in prose instead. Kept here
    // only as a record; putting it back on a page is the owner's call.
    showLogos: true,
    blurb:
      `For over ${LEGACY_YEARS} years the Dhakne family has run trusted schools and coaching institutes across Sambhaji Nagar. DAIT Institute is the family's next step — bringing the same commitment into IT, AI and digital skills.`,
    institutions: [
      { name: "SDA English School", type: "English-medium School", logo: "/images/group/sda-english-school.jpg" },
      { name: "New Dhakne's Academy", type: "Coaching Institute", logo: "/images/group/new-dhakne-academy.jpg" },
      { name: "New Maitree Classes", type: "Coaching Classes", logo: "/images/group/new-maitree-classes.jpg" },
      { name: "Bachpan International School", type: "Pre-school & School", logo: "" },
    ],
    // Management team. `photo` optional — falls back to an initials avatar.
    leadership: [
      {
        name: "Amol G. Dhakne",
        title: "Founder & CMO, DAIT Institute",
        also: "",
        photo: "/images/founder.jpg",
        founder: true,
        late: false,
      },
      {
        name: "Gangadhar Dhakne",
        title: "Educator · Coaching institutes, Sambhaji Nagar",
        also: "",
        photo: "/images/group/team/gangadhar-dhakne.jpg",
        founder: false,
        late: false,
      },
      {
        name: "M. R. Dhakne",
        title: "Founder · Schools & coaching institutes, Sambhaji Nagar",
        also: "",
        photo: "/images/group/team/mr-dhakne.jpg",
        founder: false,
        late: true,
      },
      {
        name: "Prof. D. R. Dhakne",
        title: "Founder · Schools & coaching institutes, Sambhaji Nagar",
        also: "",
        photo: "/images/group/team/dr-dhakne.jpg",
        founder: false,
        late: false,
      },
      {
        name: "Rushikesh Dhakne",
        title: "Educator · Coaching institutes, Sambhaji Nagar",
        also: "",
        photo: "/images/group/team/rushikesh-dhakne.jpg",
        founder: false,
        late: false,
      },
    ],
  },

  // Pricing strategy — penetration first. Fees are deliberately below the local
  // market (Felix ~₹35k, PIIDM/QuickXpert ₹20–45k) to win early market share.
  // This framing keeps low prices reading as an intentional launch offer, not "cheap".
  pricing: {
    launchLabel: "Founding-batch launch price",
    launchNote: "Introductory pricing for our first batches — limited seats.",
  },

  // Temporary display switches. Fees and batch start dates stay in the program
  // content (and in this config) but are hidden site-wide until pricing and the
  // batch calendar are confirmed. Flip either back to `true` to restore it
  // everywhere — no content edits needed. Both also gate the Course JSON-LD, so
  // structured data never advertises a price or date the page doesn't show.
  display: {
    /**
     * TEMPORARY - the founder is hidden across the whole site at his own
     * request. Hidden 7 Dec 2026, restored 15 Dec 2026, hidden again the
     * same day. He will say when it can go live. Set to true to restore
     * every founder surface at once:
     *   - the "Meet the founder" section on / and /why-dait/
     *   - the "Your mentor" block on program pages that have no faculty
     *   - the "About the founder" section on /business-consulting/
     *   - the "Led by ..." card in the consulting credibility block
     *   - his entry in the leadership list on /why-dait/
     *   - the endorsements (every quote names him) on / and /why-dait/
     *
     * Restoring this is ALSO a decision about crawlers: he asked that search
     * engines and AI answer engines not tie his name to DAIT as founder until
     * he says so publicly. Do not flip this, or lift the robots.txt /
     * noindex blocks, without asking him first.
     *
     * siteConfig.founder and the leadership entry are left intact rather than
     * deleted, so restoring is one boolean and not a rewrite.
     */
    showFounder: false,
    /**
     * The endorsements used to be gated on showFounder and are now their
     * own switch, because he asked for them visible while his section
     * stays hidden (16 Dec 2026).
     *
     * Know what this publishes: all five quotes name Amol in their opening
     * line, and they are verbatim words from real, named people, so they
     * cannot be anonymised. With showFounder off, the site therefore does
     * not introduce him but still carries his name five times. That is his
     * decision, taken with the trade-off stated.
     *
     * TURNED OFF AT GO-LIVE (18 Dec 2026). The pre-launch crawler blocks were
     * what kept his name out of the index while this was on; opening the site
     * to Google would have published those five quotes. Asked which he wanted,
     * he chose to hide the endorsements and go live: "hide the endorsement
     * section until i say live... and live with go live as-is".
     *
     * Turning it back on is one boolean — src/data/endorsements.ts is intact
     * and all five have consent: true. Do it only when he says so, and know
     * that the site is now indexed, so it publishes his name immediately.
     *
     * Controls the EndorsementsTabs panel on / and the Endorsements grid
     * on /why-dait/, plus the section tone either side of them.
     */
    showEndorsements: false,
    /**
     * TEMPORARY - the registered company name is hidden at the owners
     * request (7 Dec 2026). Set to true to restore it in both places it
     * appears:
     *   - legalName in the EducationalOrganization JSON-LD, which sits in
     *     the head of EVERY page
     *   - the "Who we are" paragraph on /privacy-policy/
     *
     * Note: a privacy policy is where a reader, or a regulator, looks to
     * find which legal person is the Data Fiduciary under the DPDP Act
     * 2023. While this is false the policy names only the trading name.
     * Worth a view from whoever advises on compliance.
     */
    showLegalEntity: false,
    showFees: false,
    showNextBatchDate: false,
    // The B2B "For Companies" track is parked until the offering is settled.
    // This flag hides its nav item, the homepage path card, and the hero
    // callback-form option. The PAGE itself is disabled separately, by the
    // leading underscore in src/pages/_for-companies.astro (Astro skips
    // underscore-prefixed files), so restoring the track means BOTH:
    //   1. set this to true, and
    //   2. rename _for-companies.astro back to for-companies.astro
    showForCompanies: false,
    /**
     * The homepage "Who teaches you" section. Hidden on request until the
     * owner says otherwise — set to true to bring it back, nothing else to
     * change. The section below it flips tone automatically so the
     * dark/light rhythm holds either way.
     */
    showInstructors: false,
    /**
     * The Technology & Transformation consulting practice — all seven
     * services and their pages. Hidden on request until the owner says
     * otherwise.
     *
     * Hiding happens in the CONTENT, not here: each service carries
     * `draft: true` in src/content/consulting/*.mdx, which every consumer
     * already honours — the hub, both nav menus, the page route, and the
     * chatbot's knowledge pack. This flag exists so there is one obvious
     * place that records the decision; search for it to find the files.
     *
     * To restore: set `draft: false` in the seven MDX files whose
     * `category` is "technology", and flip this to true.
     */
    showTechnologyConsulting: false,
  },

  // NOTE: the student portal lives on its own subdomain and is deliberately
  // absent from this config. siteConfig is imported by a React island, so
  // anything here is serialised into the client bundle and readable by any
  // visitor. The portal must not be linked from the site or any collateral —
  // see the studentLogin note in data/navigation.ts.

  analytics: {
    // Google Tag Manager container (copied from the existing daitinstitute.com).
    // GA4 is configured INSIDE this container, so no separate GA4 tag is needed here.
    gtmId: import.meta.env.PUBLIC_GTM_ID || "GTM-M2CXJCSP",
    ga4Id: import.meta.env.PUBLIC_GA4_ID || "", // leave blank — GA4 comes via GTM (avoids double-counting)
    metaPixelId: import.meta.env.PUBLIC_META_PIXEL_ID || "", // blank disables Meta Pixel
  },

  /**
   * Cloudflare Turnstile — the PUBLIC half of the key pair. It is rendered into
   * the page, so there is nothing to protect here; the secret lives only in
   * TURNSTILE_SECRET_KEY in the Vercel project and never touches this repo.
   *
   * Blank disables the widget everywhere, which is what makes it safe to ship:
   * src/lib/turnstile.ts skips verification when no secret is configured, so
   * the two halves can be switched on in either order without a window where
   * real enquiries are rejected.
   */
  turnstileSiteKey:
    import.meta.env.PUBLIC_TURNSTILE_SITE_KEY || "0x4AAAAAAG0EhVBxBKn8DxC6",
} as const;

/** Build a wa.me click-to-chat URL. Returns "" if no number configured. */
export function whatsappLink(message?: string): string {
  if (!siteConfig.whatsapp.number) return "";
  const text = encodeURIComponent(message ?? siteConfig.whatsapp.defaultMessage);
  return `https://wa.me/${siteConfig.whatsapp.number}?text=${text}`;
}

export type SiteConfig = typeof siteConfig;
