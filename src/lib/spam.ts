/**
 * spam.ts — the gate every lead passes before the pipeline touches it.
 *
 * Until now the only defence was a honeypot field. That stops crude bots and
 * nothing else: `/api/leads` accepts JSON from anywhere, so a script never
 * loads the form and nothing done in the browser can protect it. Every check
 * here therefore runs on the server, for all four forms at once (enquiry,
 * counselling modal, consulting, brochure).
 *
 * Why this matters more than a tidy inbox: each accepted lead emails the
 * institute, creates a Brevo contact, opens a CRM deal, and — for the brochure
 * form — mints a download token. Junk costs real money and buries real leads.
 *
 * THE TWO OUTCOMES, AND WHY THEY DIFFER
 *
 *   drop    Looks automated. We answer 200 OK and file nothing. A bot that
 *           gets an error retries, varies its payload, and eventually finds a
 *           shape that works; a bot that gets a success moves on. Never tell
 *           it why.
 *   reject  A human made a correctable mistake. Say what to fix.
 *
 * WHAT THIS IS NOT. The rate limit and duplicate memory live in the serverless
 * instance, so they hold only as long as the instance stays warm and they are
 * not shared between instances. That stops one bot hammering the endpoint —
 * the common case — but not a distributed flood. The real wall is Cloudflare
 * Turnstile, which needs a key pair from the owner; this file is deliberately
 * written so Turnstile slots in beside it rather than replacing any of it.
 *
 * Dependency-free and platform-neutral on purpose: it runs unchanged on
 * Vercel's Node runtime, Cloudflare Workers, and the dev bridge.
 */

export interface LeadContext {
  /** Client IP from the host adapter. Absent in dev; checks degrade, not fail. */
  ip?: string;
}

export type Screen =
  | { action: "accept" }
  /** Automated. Answer 200 and file nothing — `reason` is for our logs only. */
  | { action: "drop"; reason: string }
  /** A person can fix this. `message` is shown to them. */
  | { action: "reject"; reason: string; message: string };

/** What the screen needs from a lead. Mirrors LeadPayload, no import cycle. */
export interface ScreenableLead {
  name?: string;
  email?: string;
  phone?: string;
  message?: string;
  company?: string;
  source?: string;
  timeOnSiteSec?: number;
}

const LIMITS = {
  name: 80,
  email: 120,
  message: 2000,
  /** Submissions per IP per window. */
  perIp: 5,
  windowMs: 10 * 60 * 1000,
  /** A repeat of the same phone on the same form inside this window is a
      double-click or a retry, not a second enquiry. */
  duplicateMs: 10 * 60 * 1000,
  /** Nobody types a name and a phone number in under two seconds. */
  minSecondsOnSite: 2,
  /** Hard ceiling on each in-memory map, so a flood cannot exhaust memory. */
  maxTrackedKeys: 5000,
};

/* ─────────────────────────── field checks ─────────────────────────── */

/** One URL in a message is plausible ("my LinkedIn is …"); two is spam.
    Two regexes, not one with /g reused: a global regex carries lastIndex
    between .test() calls, so the same string tests true then false. */
const HAS_URL = /(https?:\/\/|www\.)/i;
const ALL_URLS = /(https?:\/\/|www\.)/gi;
const MARKUP_RE = /(\[url[=\]]|<a\s|\[link[=\]])/i;

const letters = (s: string): number => (s.match(/\p{L}/gu) || []).length;

/** Every character the same — "aaaa", "1111111111". */
const isRepeated = (s: string): boolean => s.length > 1 && /^(.)\1*$/.test(s);

/*
 * There is deliberately NO run-of-digits check here.
 *
 * 9876543210 looks like filler and is the number every Indian form example
 * uses — but it is also a real, assignable mobile, and this check *rejects*
 * rather than drops, so the one person who actually owns it would be told
 * their own number is invalid and have no way to proceed. The patterns such
 * a check would have caught are already caught: 1234567890 and 0123456789
 * fail the 6-9 rule below, and 1111111111 fails the repeated-digit rule.
 * All it added on top was the false positive.
 */

/**
 * Phone plausibility.
 *
 * Deliberately NOT "must be an Indian mobile". The audience is local, but a
 * working professional enquiring from the Gulf or the US is exactly the lead
 * worth having, and a rule that drops them costs more than the junk it stops.
 * So: any 10-15 digit number passes, EXCEPT that a number which is clearly
 * meant to be Indian must obey the Indian mobile rule (starts 6-9), and no
 * number may be filler.
 */
function phoneProblem(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    return "Please enter a valid phone number.";
  }
  if (isRepeated(digits)) {
    return "Please enter a valid phone number.";
  }
  const local =
    digits.length === 10
      ? digits
      : digits.length === 12 && digits.startsWith("91")
        ? digits.slice(2)
        : digits.length === 11 && digits.startsWith("0")
          ? digits.slice(1)
          : "";
  if (local && !/^[6-9]\d{9}$/.test(local)) {
    return "Indian mobile numbers are 10 digits starting with 6, 7, 8 or 9.";
  }
  return null;
}

/* ──────────────────── in-memory counters (per instance) ──────────────────── */

const recentByIp = new Map<string, number[]>();
const recentLeads = new Map<string, number>();

/** Drop expired entries, then enforce the size ceiling oldest-first. */
function prune(now: number): void {
  for (const [ip, stamps] of recentByIp) {
    const live = stamps.filter((t) => now - t < LIMITS.windowMs);
    if (live.length) recentByIp.set(ip, live);
    else recentByIp.delete(ip);
  }
  for (const [key, t] of recentLeads) {
    if (now - t >= LIMITS.duplicateMs) recentLeads.delete(key);
  }
  // A flood of unique IPs can still outrun the TTL sweep above.
  while (recentByIp.size > LIMITS.maxTrackedKeys) {
    const oldest = recentByIp.keys().next().value;
    if (oldest === undefined) break;
    recentByIp.delete(oldest);
  }
  while (recentLeads.size > LIMITS.maxTrackedKeys) {
    const oldest = recentLeads.keys().next().value;
    if (oldest === undefined) break;
    recentLeads.delete(oldest);
  }
}

/** Exposed for tests — the maps are module state and leak between cases. */
export function resetSpamMemory(): void {
  recentByIp.clear();
  recentLeads.clear();
}

/* ─────────────────────────────── the gate ─────────────────────────────── */

export function screenLead(
  lead: ScreenableLead,
  ctx: LeadContext = {},
  now: number = Date.now(),
): Screen {
  prune(now);

  // 1. Honeypot. A hidden field only something automated fills in.
  //    The forms post it as `company`, but their HTML input is named "hpf":
  //    Chrome autofill fills a field called "company" with the visitor's saved
  //    organisation — off-screen and with autocomplete="off" both ignored — and
  //    the enquiry was then binned here. Never name the input "company" again.
  if (lead.company && lead.company.trim() !== "") {
    return { action: "drop", reason: "honeypot" };
  }

  // 2. Required fields. Checked before anything is recorded, so a person
  //    fixing a typo and resubmitting does not burn their own rate limit.
  const name = (lead.name ?? "").trim();
  const phone = (lead.phone ?? "").trim();
  if (!name || !phone) {
    return {
      action: "reject",
      reason: "missing-required",
      message: "Name and phone are required.",
    };
  }

  // 3. Name sanity. Two letters minimum — "Li" is a name, "x" and "...." are not.
  if (name.length > LIMITS.name) {
    return {
      action: "reject",
      reason: "name-too-long",
      message: `Please keep the name under ${LIMITS.name} characters.`,
    };
  }
  if (letters(name) < 2 || isRepeated(name)) {
    return {
      action: "reject",
      reason: "name-implausible",
      message: "Please enter your full name.",
    };
  }
  if (HAS_URL.test(name) || MARKUP_RE.test(name) || /[<>]/.test(name)) {
    return { action: "drop", reason: "name-contains-link" };
  }

  // 4. Phone.
  const phoneIssue = phoneProblem(phone);
  if (phoneIssue) {
    return { action: "reject", reason: "phone-implausible", message: phoneIssue };
  }

  // 5. Email is optional, and leads.ts already falls back to phone keying when
  //    it is malformed — so a typo must not cost the lead. Only refuse what is
  //    an attack rather than a mistake.
  const email = (lead.email ?? "").trim();
  if (email.length > LIMITS.email || /[<>\r\n]/.test(email)) {
    return { action: "drop", reason: "email-malicious" };
  }

  // 6. Message. Length is a person's problem to fix; links are a bot's tell.
  const message = (lead.message ?? "").trim();
  if (message.length > LIMITS.message) {
    return {
      action: "reject",
      reason: "message-too-long",
      message: `Please keep the message under ${LIMITS.message} characters.`,
    };
  }
  const urlCount = (message.match(ALL_URLS) || []).length;
  if (urlCount >= 2 || MARKUP_RE.test(message)) {
    return { action: "drop", reason: "message-link-spam" };
  }

  // 7. Timing. timeOnSiteSec comes from the first-party session tracker, so it
  //    is client-supplied and forgeable — it raises the cost of a naive bot, it
  //    is not a wall. Undefined means the tracker never ran (privacy mode,
  //    consent refused); that is not suspicious, so the check is skipped.
  //
  //    ZERO IS ALSO SKIPPED, and that is the whole point of this paragraph.
  //    This check shipped meaning to skip an absent value, but the forms were
  //    computing `Number(s.start) || Date.now()`, so a visitor with no session
  //    record sent a measured-looking 0 and had their enquiry silently dropped
  //    behind a thank-you popup. The forms are fixed; this treats 0 as "no
  //    measurement" as well, so the next client that fabricates one cannot
  //    bring it back. Nobody submits a form in a measured zero seconds, and a
  //    bot that posts straight to the API sends no timing at all — Turnstile,
  //    not this, is what answers that case now.
  const seconds = lead.timeOnSiteSec;
  if (typeof seconds === "number" && seconds > 0 && seconds < LIMITS.minSecondsOnSite) {
    return { action: "drop", reason: "submitted-too-fast" };
  }

  // 8. Duplicate. Same number, same form, inside ten minutes: a double-click or
  //    a retry after a slow response. Answer 200 so the visitor sees success —
  //    their first submission is already filed — and do not file it twice.
  const dupKey = `${phone.replace(/\D/g, "")}|${lead.source ?? ""}`;
  const seen = recentLeads.get(dupKey);
  if (seen !== undefined && now - seen < LIMITS.duplicateMs) {
    return { action: "drop", reason: "duplicate" };
  }

  // 9. Rate limit, per IP. Recorded last so that only submissions which were
  //    going to be filed count against the limit.
  if (ctx.ip) {
    const stamps = recentByIp.get(ctx.ip) ?? [];
    if (stamps.length >= LIMITS.perIp) {
      return {
        action: "reject",
        reason: "rate-limited",
        message:
          "We have already received a few enquiries from you. Please call or WhatsApp us instead.",
      };
    }
    recentByIp.set(ctx.ip, [...stamps, now]);
  }

  recentLeads.set(dupKey, now);
  return { action: "accept" };
}
