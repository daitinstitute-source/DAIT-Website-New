/**
 * endorsements.ts — personal endorsements of the founder.
 *
 * These are NOT institute or student testimonials. They are people who know
 * Amol's work directly — IIM faculty who taught him, batchmates, CEOs, CIOs
 * and IT heads he has worked with, DY Patil faculty. That distinction matters:
 * the consulting practice sells his judgement, and judgement is vouched for by
 * the people who have seen it, not by course reviews.
 *
 * ── CONSENT GATE ──────────────────────────────────────────────────────────
 * An entry renders on the live site ONLY when `consent: true`. These are real,
 * named people with photos and job titles, so each one needs their actual
 * sign-off on the exact wording before it goes public — a quote someone gave
 * you on WhatsApp is not yet a quote they agreed to publish under their name
 * and employer.
 *
 * Entries with `consent: false` show on `npm run dev` only, so the layout can
 * be reviewed, and are stripped from every production build. There is no way
 * to ship an unconsented endorsement by accident.
 *
 * ── FILLING ONE IN ────────────────────────────────────────────────────────
 * `highlight` lists phrases that appear inside `quote`; each is rendered with
 * a marker-pen emphasis. Keep it to 1–2 short phrases per quote — highlighting
 * half a paragraph highlights nothing. Match the text exactly (case is
 * ignored); a phrase that is not in the quote is simply not highlighted.
 *
 * Photos go in `public/images/endorsements/<slug>.jpg`, ~600×600 square. A
 * missing file falls back to an initials avatar, so the path can be wired
 * ahead of the file landing.
 */

export type EndorsementGroup = "academia" | "leadership" | "technology" | "peers";

export interface Endorsement {
  /** Full name as they want it published. */
  name: string;
  /** Their ROLE alone, e.g. "Professor of Marketing". Headlines the card. */
  title: string;
  /** Their organisation, e.g. "IIM Nagpur". Sits under the role. */
  org?: string;
  /** How Amol knows them — the line that makes the endorsement checkable. */
  relationship: string;
  group: EndorsementGroup;
  /** Their words. First person, about Amol. */
  quote: string;
  /** Phrases inside `quote` to emphasise. 1–2 short ones. */
  highlight: string[];
  /** `/images/endorsements/<slug>.jpg` — falls back to an initials avatar. */
  photo?: string;
  /** Optional profile link, so a reader can verify the person is real. */
  linkedin?: string;
  /** One endorsement may lead the section as a wide card. */
  featured?: boolean;
  /** Published ONLY when true. See the consent gate above. */
  consent: boolean;
}

/** Group labels + icons. Order here is the order groups appear in the strip. */
export const endorsementGroups: Record<
  EndorsementGroup,
  { label: string; plural: string; icon: string }
> = {
  academia: { label: "Academia", plural: "faculty", icon: "lucide:graduation-cap" },
  leadership: { label: "Business leadership", plural: "founders & CEOs", icon: "lucide:briefcase" },
  technology: { label: "Technology leadership", plural: "CIOs & IT heads", icon: "lucide:cpu" },
  peers: { label: "Peers", plural: "IIM peers", icon: "lucide:users" },
};

/**
 * The real endorsements, as the people themselves wrote them.
 *
 * Quotes are VERBATIM. Trim nothing but trailing whitespace and a missing full
 * stop — an endorsement that has been tidied up is no longer the thing the
 * person agreed to, and these are named people with employers.
 *
 * Order matters: the first entry leads the spotlight on the homepage, so the
 * strongest institutional name goes first.
 */
export const endorsements: Endorsement[] = [
  {
    name: "Himanshu Srivastava",
    title: "Assistant Professor",
    org: "IIM Raipur",
    relationship: "Teaches me on the Chief Marketing Officer Programme at IIM Raipur",
    group: "academia",
    quote:
      "Amol is a thoughtful and driven professional whom I had the pleasure of knowing through the CMO Programme at IIM Raipur. He combines strong strategic instincts with genuine integrity and ambition. Watching him build DAIT Institute, I have no doubt he will create real impact in the education and AI space. I endorse him wholeheartedly.",
    highlight: ["strong strategic instincts with genuine integrity"],
    photo: "/images/endorsements/himanshu-srivastava.jpg",
    featured: true,
    consent: true,
  },
  {
    name: "Ashish Singh",
    title: "Co-founder & CBO",
    org: "ScatterPie Analytics",
    relationship: "Worked with me at ScatterPie Analytics",
    group: "leadership",
    quote:
      "Amol is a rare blend of capability and character. In our time working together at ScatterPie Analytics, he earned trust through his dedication, maturity, and clarity of purpose. It has been a privilege to support his journey as he builds DAIT Institute, and I have no doubt he will make a meaningful impact. I endorse him wholeheartedly.",
    highlight: ["a rare blend of capability and character"],
    photo: "/images/endorsements/ashish-singh.jpg",
    consent: true,
  },
  {
    name: "Ketki Ramavat",
    title: "Assistant Professor",
    org: "Lotus Business School",
    relationship: "Worked with me when I ran admissions marketing at Lotus Business School",
    group: "academia",
    quote:
      "Amol served as our Digital Marketing Manager at Lotus Business School, leading the admission campaigns for our graduate and postgraduate programmes. He brought strategic clarity and disciplined execution to our outreach, strengthening our digital presence and supporting a measurable improvement in enquiry and enrolment quality. He is a dependable, results-oriented professional, and I would gladly recommend him.",
    highlight: ["a measurable improvement in enquiry and enrolment quality"],
    photo: "/images/endorsements/ketki-ramavat.jpg",
    consent: true,
  },
  {
    name: "Dheeraj Agrawal",
    title: "Training & Placement Officer",
    org: "Dr. D. Y. Patil College of Engineering & Technology",
    relationship: "Placement officer during my engineering degree",
    group: "academia",
    quote:
      "Amol was among the promising students at Dr. D. Y. Patil College of Engineering & Technology during his graduation years. He combined a strong work ethic with genuine curiosity and a positive attitude. He had the makings of a leader, and I am delighted to see him channel that into his professional journey. I recommend him wholeheartedly.",
    highlight: ["He had the makings of a leader"],
    photo: "/images/endorsements/dheeraj-agrawal.jpg",
    consent: true,
  },
  {
    name: "Anil Arya",
    title: "Chief Marketing Officer",
    org: "Group Intelmac",
    relationship: "IIM Raipur batchmate — Chief Marketing Officer Programme",
    group: "peers",
    quote:
      "I had the opportunity to engage with Amol during the Chief Marketing Officer Programme at IIM Raipur, where he distinguished himself through analytical rigour and strategic maturity. He consistently bridged conceptual frameworks with practical business application, contributing insights that reflected both industry depth and intellectual discipline. He possesses the strategic vision and leadership temperament to excel in senior marketing roles, and I am confident he will continue to make a significant impact in his field.",
    highlight: ["analytical rigour and strategic maturity"],
    photo: "/images/endorsements/anil-arya.jpg",
    consent: true,
  },
];

/**
 * Splits a quote into plain and highlighted runs.
 *
 * Longest phrases are matched first, so a phrase that contains another does
 * not get chopped in half by it. The returned text is rendered through Astro's
 * normal escaping — the data file never carries HTML, which is what keeps a
 * pasted quote from being able to inject markup.
 */
export function splitQuote(
  quote: string,
  highlight: string[] = [],
): { text: string; hl: boolean }[] {
  const phrases = highlight.filter((h) => h.trim().length > 0);
  if (phrases.length === 0) return [{ text: quote, hl: false }];

  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = [...phrases]
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join("|");

  const lowered = phrases.map((p) => p.toLowerCase());
  return quote
    .split(new RegExp(`(${pattern})`, "gi"))
    .filter((part) => part.length > 0)
    .map((part) => ({ text: part, hl: lowered.includes(part.toLowerCase()) }));
}

/** The endorsements cleared for publication. */
export const liveEndorsements = endorsements.filter((e) => e.consent);

/**
 * Avatar fallback initials. Drops honorifics and the bracket markers used by
 * placeholder entries, so a half-filled entry still renders something sane.
 */
export function endorsementInitials(name: string): string {
  return (
    name
      .replace(/[[\]—]/g, " ")
      .replace(/prof\.?|dr\.?|mr\.?|mrs\.?/gi, "")
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .filter((c) => /[A-Za-z]/.test(c ?? ""))
      .slice(0, 2)
      .join("")
      .toUpperCase() || "—"
  );
}
