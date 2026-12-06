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
 * SAMPLES — every entry below is `consent: false`, so none of this reaches the
 * live site. They are here to show the layout and, more usefully, to model
 * what a strong endorsement looks like when you go and ask for one:
 *
 *   - it names something specific and checkable, not "great guy, hard worker"
 *   - it comes from a stated vantage point ("I taught him", "he reported to me")
 *   - it is short. Three sentences beats ten.
 *
 * Replace the name/title/quote with the real thing and set consent: true.
 */
export const endorsements: Endorsement[] = [
  {
    name: "[ IIM professor — their name ]",
    title: "[ Professor of Marketing ]",
    org: "[ IIM ——— ]",
    relationship: "Taught me on the MBA programme at IIM",
    group: "academia",
    quote:
      "I have taught several hundred managers on this programme, and a small number of them argue with the data rather than the slide. Amol was one. He would come to a strategy class having already pulled the numbers apart, and the questions he asked were the ones I would have asked in year two of a consulting engagement, not week three of a course.",
    highlight: ["argue with the data rather than the slide"],
    photo: "/images/endorsements/iim-professor.jpg",
    featured: true,
    consent: false,
  },
  {
    name: "[ CIO — their name ]",
    title: "[ Chief Information Officer ]",
    org: "[ Company ——— ]",
    relationship: "Worked with me on a digital transformation programme",
    group: "technology",
    quote:
      "We had three integrator proposals and no honest way to compare them. Amol rewrote the scope from our side of the table, and two of the three quotes moved materially once they were answering the same question. He also told us where he thought we should not spend, which is not what you expect from someone being paid by the day.",
    highlight: ["told us where he thought we should not spend"],
    photo: "/images/endorsements/cio.jpg",
    consent: false,
  },
  {
    name: "[ CEO — their name ]",
    title: "[ Founder & CEO ]",
    org: "[ Company ——— ]",
    relationship: "Client — B2B growth and go-to-market",
    group: "leadership",
    quote:
      "Most marketing people show you a dashboard. Amol showed us which of our three products was quietly losing money on acquisition and argued we should stop selling it. We did. Revenue dipped for a quarter and margin has not looked back since.",
    highlight: ["argued we should stop selling it"],
    photo: "/images/endorsements/ceo.jpg",
    consent: false,
  },
  {
    name: "[ IT head — their name ]",
    title: "[ Head of IT ]",
    org: "[ Company ——— ]",
    relationship: "Partnered on cloud and DevOps advisory",
    group: "technology",
    quote:
      "He is comfortable saying 'I don't know, let me find out' in front of a steering committee, and then actually coming back with the answer. In this industry that is rarer than it should be.",
    highlight: ["actually coming back with the answer"],
    photo: "/images/endorsements/it-head.jpg",
    consent: false,
  },
  {
    name: "[ DY Patil faculty — their name ]",
    title: "[ Professor ]",
    org: "[ DY Patil ——— ]",
    relationship: "Faculty colleague — guest sessions and student mentoring",
    group: "academia",
    quote:
      "Our students remember his sessions because he brings live campaign data and lets them get it wrong in the room. That is harder to prepare than a lecture, and it is the reason placement conversations go differently for the students who attended.",
    highlight: ["lets them get it wrong in the room"],
    photo: "/images/endorsements/dypatil-faculty.jpg",
    consent: false,
  },
  {
    name: "[ IIM batchmate — their name ]",
    title: "[ Their current role ]",
    org: "[ Company ——— ]",
    relationship: "IIM batchmate",
    group: "peers",
    quote:
      "Two years in the same study group. When a case had a number nobody could reconcile, the group waited for Amol to find it, and he usually did. He is also the person who told me honestly that my own business plan would not work, which I did not enjoy and should have listened to sooner.",
    highlight: ["told me honestly that my own business plan would not work"],
    photo: "/images/endorsements/iim-peer.jpg",
    consent: false,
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
