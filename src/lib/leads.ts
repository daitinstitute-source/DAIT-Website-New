/**
 * The lead pipeline, with no hosting platform baked in.
 *
 * The site has lived on both Cloudflare Pages and Vercel, and the two disagree on
 * everything except the work itself: where functions live, how a request arrives,
 * where env vars come from. So the work lives here and each host gets a thin
 * adapter (`api/leads.ts` for Vercel, `functions/api/leads.ts` for Cloudflare, plus
 * the dev bridge in astro.config.mjs). Moving hosts should never mean rewriting this.
 *
 * On each lead:
 *   1. Screen it (src/lib/spam.ts) — honeypot, field sanity, rate limit, dupes
 *   2. Notify the institute (transactional email to LEADS_TO_EMAIL)
 *   3. Upsert the contact into a Brevo list, which triggers the nurture automation
 *   4. Create a Brevo CRM deal linked to that contact, the card worked in Deals
 *   5. Optionally forward the raw payload to LEAD_WEBHOOK_URL (e.g. a WhatsApp BSP)
 *   6. Append a row to the institute's own Google Sheet, via SHEET_WEBHOOK_URL
 *
 * NO auto-reply is sent to the enquirer; outbound mail goes to LEADS_TO_EMAIL only.
 * Every downstream step is best-effort: a flaky provider never fails the visitor.
 * Field names in the payload are the CONTRACT, do not rename (see EnquiryForm.tsx).
 *
 * CONTACT IDENTITY: Brevo keys contacts by email, but our forms only require name +
 * phone. Phone-only leads are therefore keyed by `ext_id` = the E.164 phone, so every
 * lead lands in the CRM and repeat enquiries dedupe onto one contact.
 *
 * Required env:  BREVO_API_KEY, LEADS_TO_EMAIL, LEADS_FROM_EMAIL
 * Optional env:  LEADS_FROM_NAME, BREVO_LIST_ID, BREVO_PIPELINE_ID, BREVO_STAGE_ID,
 *                LEAD_WEBHOOK_URL, SHEET_WEBHOOK_URL + SHEET_WEBHOOK_SECRET
 */

import { mintBrochureToken, brochureSecret } from "./brochure.js";
import { screenLead, type LeadContext } from "./spam.js";
import { verifyTurnstile } from "./turnstile.js";

export type { LeadContext } from "./spam.js";

export interface Env {
  BREVO_API_KEY?: string;
  LEADS_TO_EMAIL?: string;
  LEADS_FROM_EMAIL?: string;
  LEADS_FROM_NAME?: string;
  BREVO_LIST_ID?: string;
  BREVO_PIPELINE_ID?: string;
  BREVO_STAGE_ID?: string;
  LEAD_WEBHOOK_URL?: string;
  /**
   * Apps Script Web App that appends each lead to the institute's own Google
   * Sheet. Deliberately NOT the same slot as LEAD_WEBHOOK_URL, which is
   * reserved for the portal hook and a WhatsApp BSP later — one hook consumed
   * by the ledger would mean rebuilding this the day either of those lands.
   */
  SHEET_WEBHOOK_URL?: string;
  /** Shared secret the Apps Script checks before it writes a row. */
  SHEET_WEBHOOK_SECRET?: string;
  /** HMAC key for brochure download tokens. Falls back to BREVO_API_KEY. */
  BROCHURE_SECRET?: string;
  /**
   * Cloudflare Turnstile secret. UNSET MEANS VERIFICATION IS SKIPPED — see the
   * header of src/lib/turnstile.ts for why that is the deliberate default.
   */
  TURNSTILE_SECRET_KEY?: string;
}

export interface LeadPayload {
  name?: string;
  email?: string;
  phone?: string;
  programInterest?: string;
  audienceType?: string;
  message?: string;
  /**
   * Set by the brochure form to request a download token. Either a language
   * ("en" | "mr") for the institute brochure, or a program slug for that
   * course's own. Normalised inside mintBrochureToken — never trusted raw.
   */
  brochure?: string;
  company?: string; // honeypot
  /**
   * Cloudflare Turnstile token from the widget. Verified in src/lib/turnstile.ts
   * and never stored or forwarded — it is single use and worthless afterwards.
   */
  turnstileToken?: string;
  source?: string; // page the form was submitted on (conversion page)
  // First-party engagement (from the BaseLayout session tracker):
  leadSource?: string; // main source: Direct / Google / Facebook / Referral: … / WhatsApp
  landingPage?: string; // first page of the session
  pagesViewed?: number; // pages viewed this session before converting
  timeOnSiteSec?: number; // seconds on site before converting
  visitor?: string; // "new" | "returning"
  visitNumber?: number; // which visit this is
  referrer?: string;
  submittedAt?: string;
  /**
   * Free-form extra parameters passed per form instance (EnquiryForm `extraFields`).
   * Keys matching a Brevo contact attribute (UPPERCASED) are written as real,
   * filterable attributes; every key is also written into the deal notes, so a
   * param is never silently dropped just because the attribute doesn't exist yet.
   */
  extra?: Record<string, string | number | boolean>;
}

/** "3m 20s" from seconds. */
const fmtDuration = (sec = 0): string => {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${s % 60}s` : `${s}s`;
};

/** What the pipeline reports back; each adapter turns this into its own response. */
export interface LeadResult {
  ok: boolean;
  error?: string;
  notified?: boolean;
  contacted?: boolean;
  dealt?: boolean;
  forwarded?: boolean;
  /** Written to the institute's own Google Sheet ledger. */
  sheeted?: boolean;
  /**
   * Short-lived token for /api/brochure, present only when the lead asked for
   * a brochure AND was actually filed. Minting it here is the whole gate: the
   * token cannot exist without a lead behind it.
   */
  brochureToken?: string;
}

export interface LeadResponse {
  status: number;
  body: LeadResult;
}

const result = (body: LeadResult, status = 200): LeadResponse => ({ status, body });

const esc = (s: string): string =>
  s.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c] as string);

const firstName = (name = "") => name.trim().split(/\s+/)[0] || "there";

/**
 * Normalise an Indian phone to E.164 (+91...) so Brevo SMS/WhatsApp accepts it.
 * Returns "" for anything that isn't a plausible number: Brevo rejects the whole
 * contact on a malformed value, so a typo would cost us the entire lead record.
 */
function normalisePhone(raw = ""): string {
  const digits = raw.replace(/[^\d+]/g, "");
  const only = digits.replace(/\D/g, "");
  let e164 = "";
  if (digits.startsWith("+")) e164 = `+${only}`;
  else if (only.length === 10) e164 = `+91${only}`;
  else if (only.length === 12 && only.startsWith("91")) e164 = `+${only}`;
  else if (only) e164 = `+${only}`;
  return only.length >= 10 && only.length <= 15 ? e164 : "";
}

/**
 * Same guard for email. Visitors do type "asdf" into an optional email field, and
 * Brevo answers a malformed address with a 400 that kills the contact upsert - so
 * screen it here and fall back to keying the contact by phone instead.
 */
const isEmail = (s?: string): s is string => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((s ?? "").trim());

const FROM = (env: Env) => ({
  email: env.LEADS_FROM_EMAIL || "no-reply@daitinstitute.com",
  name: env.LEADS_FROM_NAME || "DAIT Institute",
});

/** Send a transactional email via Brevo. */
async function brevoEmail(
  env: Env,
  to: { email: string; name?: string },
  subject: string,
  htmlContent: string,
  replyTo?: { email: string; name?: string },
): Promise<boolean> {
  if (!env.BREVO_API_KEY) {
    why("email", "BREVO_API_KEY is not set");
    return false;
  }
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: FROM(env), to: [to], subject, htmlContent, ...(replyTo ? { replyTo } : {}) }),
  });
  if (!res.ok) why("email", `Brevo returned ${res.status} ${await peek(res)}`);
  return res.ok;
}

/**
 * Why a delivery channel failed.
 *
 * Every channel below returned a bare false/null whether the key was absent or
 * Brevo rejected the call, and nothing distinguished the two: the log said
 * `email=false contact=false deal=false`, which means both "no API key is
 * configured" and "Brevo says your key is invalid". That ambiguity cost a day.
 */
function why(channel: string, detail: string): void {
  console.log(`[leads] ${channel} failed:`, detail);
}

/** First 200 characters of an error body — Brevo puts its reason there. */
async function peek(res: Response): Promise<string> {
  return (await res.text().catch(() => "")).slice(0, 200);
}

/** New-lead alert to the institute. */
async function notifyInstitute(env: Env, lead: LeadPayload): Promise<boolean> {
  if (!env.LEADS_TO_EMAIL) {
    why("email", "LEADS_TO_EMAIL is not set — nowhere to send the alert");
    return false;
  }
  const rows: Array<[string, string]> = [
    ["Name", lead.name ?? ""],
    ["Phone", lead.phone ?? ""],
    ["Email", lead.email ?? "—"],
    ["Program", lead.programInterest ?? "general"],
    ["Audience", lead.audienceType ?? ""],
    ["Message", lead.message ?? "—"],
    ["Main source", lead.leadSource ?? "Direct"],
    ["Landing page", lead.landingPage ?? "—"],
    ["Converted on", lead.source ?? "—"],
    ["Pages viewed", String(lead.pagesViewed ?? 1)],
    ["Time on site", fmtDuration(lead.timeOnSiteSec)],
    ["Visitor", `${lead.visitor ?? "new"}${lead.visitNumber ? ` · visit #${lead.visitNumber}` : ""}`],
    ["Referrer", lead.referrer || "—"],
    ["Submitted", lead.submittedAt ?? ""],
    ...Object.entries(lead.extra ?? {}).map(
      ([k, v]) => [k, String(v)] as [string, string],
    ),
  ];
  const html = `
    <h2 style="font-family:sans-serif">New DAIT enquiry — ${esc(lead.programInterest ?? "general")}</h2>
    <table style="border-collapse:collapse;font-family:sans-serif;font-size:14px">
      ${rows
        .map(([k, v]) => `<tr><td style="padding:6px 12px;color:#666"><b>${esc(k)}</b></td><td style="padding:6px 12px">${esc(String(v))}</td></tr>`)
        .join("")}
    </table>`;
  return brevoEmail(
    env,
    { email: env.LEADS_TO_EMAIL, name: "DAIT Admissions" },
    `New enquiry: ${lead.name ?? "Unknown"} — ${lead.programInterest ?? "general"}`,
    html,
    isEmail(lead.email) ? { email: lead.email, name: lead.name } : undefined,
  );
}

/**
 * Upsert the contact into Brevo (+ list) — the automation trigger, and the record
 * the CRM deal hangs off. Returns the Brevo contact id, or null on failure.
 *
 * Identity: email when we have one, otherwise `ext_id` = E.164 phone. Without this
 * fallback every phone-only lead (the compact form collects no email at all) would
 * be dropped here and never appear in the CRM.
 */
async function upsertContact(env: Env, lead: LeadPayload): Promise<number | null> {
  if (!env.BREVO_API_KEY) {
    why("contact", "BREVO_API_KEY is not set");
    return null;
  }

  const phone = normalisePhone(lead.phone);
  const email = isEmail(lead.email) ? lead.email.trim() : "";
  const identity = email ? { email } : phone ? { ext_id: phone } : null;
  if (!identity) return null; // no email and no usable phone — nothing to key on

  const attributes: Record<string, string | number | boolean> = {
    FIRSTNAME: firstName(lead.name),
    SMS: phone,
    WHATSAPP: phone,
    PROGRAM: lead.programInterest ?? "general",
    AUDIENCE: lead.audienceType ?? "",
    SOURCE: lead.source ?? "",
    LEAD_SOURCE: lead.leadSource ?? "Direct",
    LANDING_PAGE: lead.landingPage ?? "",
    PAGES_VIEWED: lead.pagesViewed ?? 1,
    TIME_ON_SITE: fmtDuration(lead.timeOnSiteSec),
    VISITOR: lead.visitor ?? "new",
  };
  // Extras become real attributes when the matching one exists in Brevo; unknown
  // keys are ignored by the API here but still captured in the deal notes below.
  for (const [k, v] of Object.entries(lead.extra ?? {})) {
    const key = k.toUpperCase().replace(/[^A-Z0-9_]/g, "_");
    if (!(key in attributes)) attributes[key] = v;
  }

  const headers = {
    "api-key": env.BREVO_API_KEY,
    "content-type": "application/json",
    accept: "application/json",
  };
  const listIds = env.BREVO_LIST_ID ? { listIds: [Number(env.BREVO_LIST_ID)] } : {};

  const res = await fetch("https://api.brevo.com/v3/contacts", {
    method: "POST",
    headers,
    body: JSON.stringify({ ...identity, updateEnabled: true, attributes, ...listIds }),
  });

  // Created → 201 with { id }. Already existed → 204 with no body, so look the id up.
  if (res.status === 201) {
    const body = (await res.json().catch(() => null)) as { id?: number } | null;
    if (body?.id) return body.id;
  }

  // Brevo refuses to put one phone on two contacts. That fires whenever someone
  // enquires twice under different identities → phone-only first, then with an email,
  // or two different emails. Without this branch the repeat lead gets NO contact at
  // all, so it never joins the list and the nurture automation never runs. Merge onto
  // the contact that already owns the phone instead, leaving SMS/WHATSAPP untouched.
  if (res.status === 400 && phone) {
    const err = (await res.json().catch(() => null)) as { code?: string } | null;
    if (err?.code !== "duplicate_parameter") return null;

    const byPhone = await fetch(
      `https://api.brevo.com/v3/contacts/${encodeURIComponent(phone)}?identifierType=phone_id`,
      { headers },
    );
    if (!byPhone.ok) return null;
    const existing = (await byPhone.json().catch(() => null)) as { id?: number } | null;
    if (!existing?.id) return null;

    const merged: Record<string, string | number | boolean> = { ...attributes };
    delete merged.SMS;
    delete merged.WHATSAPP;
    await fetch(`https://api.brevo.com/v3/contacts/${existing.id}`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ attributes: merged, ...listIds }),
    }).catch(() => null);
    return existing.id;
  }

  if (!res.ok && res.status !== 204) {
    why("contact", `Brevo returned ${res.status} ${await peek(res)}`);
    return null;
  }

  const ident = email || phone;
  const look = await fetch(
    `https://api.brevo.com/v3/contacts/${encodeURIComponent(ident)}?identifierType=${email ? "email_id" : "ext_id"}`,
    { headers },
  );
  if (!look.ok) return null;
  const found = (await look.json().catch(() => null)) as { id?: number } | null;
  return found?.id ?? null;
}

/**
 * Create the CRM deal — this is what you actually work in Brevo → Deals.
 * Linked to the contact so calling/emailing from the card just works.
 * Pipeline/stage ids are sent when configured and dropped on a 400 — some
 * Brevo accounts treat them as read-only on create.
 */
async function createDeal(env: Env, lead: LeadPayload, contactId: number | null): Promise<boolean> {
  if (!env.BREVO_API_KEY) {
    why("deal", "BREVO_API_KEY is not set");
    return false;
  }
  const apiKey = env.BREVO_API_KEY;

  const extras = Object.entries(lead.extra ?? {}).map(([k, v]) => `${k}: ${v}`);
  const notes = [
    `Phone: ${normalisePhone(lead.phone) || "—"}`,
    `Email: ${lead.email || "—"}`,
    `Program: ${lead.programInterest ?? "general"}`,
    `Audience: ${lead.audienceType ?? "—"}`,
    `Message: ${lead.message || "—"}`,
    "",
    `Main source: ${lead.leadSource ?? "Direct"}`,
    `Landing page: ${lead.landingPage ?? "—"}`,
    `Converted on: ${lead.source ?? "—"}`,
    `Pages viewed: ${lead.pagesViewed ?? 1} · Time on site: ${fmtDuration(lead.timeOnSiteSec)}`,
    `Visitor: ${lead.visitor ?? "new"}${lead.visitNumber ? ` (visit #${lead.visitNumber})` : ""}`,
    `Referrer: ${lead.referrer || "—"}`,
    ...(extras.length ? ["", "— Extra —", ...extras] : []),
  ].join("\n");

  const post = (withPipeline: boolean) =>
    fetch("https://api.brevo.com/v3/crm/deals", {
      method: "POST",
      headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        name: `${lead.name ?? "Unknown"} — ${lead.programInterest ?? "general"}`,
        attributes: {
          ...(withPipeline && env.BREVO_PIPELINE_ID ? { pipeline: env.BREVO_PIPELINE_ID } : {}),
          ...(withPipeline && env.BREVO_STAGE_ID ? { deal_stage: env.BREVO_STAGE_ID } : {}),
          deal_description: notes,
        },
        ...(contactId ? { linkedContactsIds: [contactId] } : {}),
      }),
    });

  let res = await post(true);
  // Single-pipeline Brevo accounts treat `pipeline` / `deal_stage` as read-only on
  // create and reject the whole call with 400. Dropping them is safe: the deal then
  // defaults to the first stage ("New") of the only pipeline — exactly where a fresh
  // lead belongs. Accounts that do accept the ids keep honouring them.
  if (res.status === 400 && (env.BREVO_PIPELINE_ID || env.BREVO_STAGE_ID)) res = await post(false);
  if (!res.ok) why("deal", `Brevo returned ${res.status} ${await peek(res)}`);
  return res.ok;
}

/**
 * The institute's own ledger: one row per lead in a Google Sheet, written
 * through an Apps Script Web App.
 *
 * WHY THIS EXISTS. Until now a lead survived only if Brevo accepted it. When
 * Brevo refused — silently, for fifteen weeks in 2026 — the single remaining
 * copy was a line in a Vercel log that expires. This channel is the answer to
 * "I cannot rely on Brevo": the Sheet belongs to the institute, opens in a
 * browser, needs no API to read, and exports to Excel from the File menu.
 *
 * WHY APPS SCRIPT RATHER THAN THE SHEETS API. The official route needs a
 * Google Cloud project, a service account, and an RSA private key sitting in
 * Vercel's environment. A bound Apps Script needs none of those: it already
 * runs as the Sheet's owner, so the only credential involved is a shared
 * secret we invent, and losing it exposes nothing but the ability to append
 * junk rows to one spreadsheet.
 *
 * The secret is REQUIRED, not optional. A Web App deployed as "anyone" is a
 * public URL that writes to the institute's records; without a check on the
 * far side, anyone who found it in a log could fill the ledger with noise.
 * The script refuses a request whose secret does not match, so a missing
 * secret here would fail every write loudly rather than quietly open the door.
 *
 * Best-effort like every other channel — a Google outage must never cost a
 * visitor their enquiry — but it is the channel whose failure matters most
 * now, so it is named in the delivered log line like the rest.
 */
async function appendToSheet(env: Env, lead: LeadPayload): Promise<boolean> {
  if (!env.SHEET_WEBHOOK_URL) return false;
  if (!env.SHEET_WEBHOOK_SECRET) {
    why("sheet", "SHEET_WEBHOOK_URL is set but SHEET_WEBHOOK_SECRET is not — refusing to post unauthenticated");
    return false;
  }

  // Strip the Turnstile token for the same reason forwardWebhook does: it is
  // spent, and a spreadsheet is the last place a credential-shaped string
  // belongs. The honeypot goes too — it is always empty by the time a lead
  // reaches here, and a column of blanks helps nobody.
  const { turnstileToken: _spent, company: _hp, extra, ...rest } = lead;

  const res = await fetch(env.SHEET_WEBHOOK_URL, {
    method: "POST",
    // text/plain is not a mistake. Apps Script Web Apps reject a cross-origin
    // POST that triggers a CORS preflight, and application/json does exactly
    // that; text/plain is a "simple" content type and goes straight through.
    // The script JSON.parses the body regardless.
    headers: { "content-type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      secret: env.SHEET_WEBHOOK_SECRET,
      lead: {
        ...rest,
        // Flatten `extra` so the sheet gets a real "Form" column rather than
        // a JSON blob nobody can filter on.
        form: typeof extra?.form === "string" ? extra.form : "",
        extra: extra ? JSON.stringify(extra) : "",
      },
    }),
  });

  if (!res.ok) {
    why("sheet", `${res.status} ${await peek(res)}`);
    return false;
  }

  // Apps Script answers 200 for a thrown error as readily as for a success,
  // so the status code alone proves nothing. The script returns {ok:true} on a
  // written row; anything else is a failure wearing a 200.
  const body = await res.text().catch(() => "");
  if (!body.includes('"ok":true')) {
    why("sheet", `200 but not ok: ${body.slice(0, 200)}`);
    return false;
  }
  return true;
}

async function forwardWebhook(env: Env, lead: LeadPayload): Promise<boolean> {
  if (!env.LEAD_WEBHOOK_URL) return false;
  // The Turnstile token is stripped, not forwarded. It is spent by the time we
  // get here and worthless to anything downstream, and a CRM or automation tool
  // is the last place a credential-shaped string should be stored.
  const { turnstileToken: _spent, ...forwardable } = lead;
  const res = await fetch(env.LEAD_WEBHOOK_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(forwardable),
  });
  return res.ok;
}

/**
 * Run one lead through the whole pipeline. Adapters parse the request body and
 * render the response; everything in between happens here.
 */
export async function handleLead(
  lead: LeadPayload,
  env: Env,
  ctx: LeadContext = {},
): Promise<LeadResponse> {
  // Everything that decides whether this is a real enquiry lives in spam.ts.
  // `drop` answers 200 and files nothing: an error teaches a bot to vary its
  // payload until something works, a success teaches it to move on.
  const screen = screenLead(lead, ctx);
  if (screen.action === "drop") {
    console.log("[leads] dropped:", screen.reason, "|", lead.source ?? "");
    return result({ ok: true });
  }
  if (screen.action === "reject") {
    return result({ ok: false, error: screen.message }, 422);
  }

  // Turnstile runs AFTER spam.ts, not before: spam.ts is synchronous and free,
  // so there is no reason to spend a network round trip proving that something
  // with a filled honeypot came from a real browser. Everything that gets this
  // far looks like a genuine enquiry, and this is the check that decides
  // whether a real browser actually produced it.
  const human = await verifyTurnstile(lead.turnstileToken, env.TURNSTILE_SECRET_KEY, ctx.ip);
  if (!human.ok) {
    console.log("[leads] turnstile:", human.reason, "|", lead.source ?? "");
    return result({ ok: false, error: human.message }, 422);
  }

  // Fan out; never fail the user if a downstream is flaky.
  // The CRM pair runs sequentially, a deal needs its contact id to link to.
  const [notified, crm, forwarded, sheeted] = await Promise.all([
    notifyInstitute(env, lead).catch(() => false),
    upsertContact(env, lead)
      .catch(() => null)
      .then(async (contactId) => ({
        contacted: contactId !== null,
        dealt: await createDeal(env, lead, contactId).catch(() => false),
      })),
    forwardWebhook(env, lead).catch(() => false),
    appendToSheet(env, lead).catch(() => false),
  ]);

  // Always say which channels actually took the lead, not only when all four
  // fail. handleLead answers 200 even when nothing is delivered — deliberately,
  // so a flaky Brevo never costs a lead — which means the form shows a
  // thank-you either way and NOBODY can tell from either end that the contact
  // was refused. The expensive case is exactly that half-landing: the email
  // arrives, the contact does not, and the lead is never followed up.
  //
  // No PII on this line: booleans, the page, and whether there was an email to
  // key on. A lead with no email is keyed on ext_id (the phone), so it appears
  // in Brevo with a BLANK email column — which is how two real enquiries can be
  // in Brevo and still look missing.
  console.log(
    "[leads] delivered:",
    `email=${notified} contact=${crm.contacted} deal=${crm.dealt} webhook=${forwarded} sheet=${sheeted}`,
    "|",
    lead.source ?? "-",
    "|",
    isEmail(lead.email) ? "keyed on email" : "keyed on phone (blank email in Brevo)",
  );

  if (!notified && !forwarded && !crm.contacted && !sheeted) {
    // Nothing delivered (no credentials, or every provider failed). Leave a trace.
    // The Turnstile token is stripped before this is written. It is spent and
    // worthless by now, but it is a credential-shaped string ~500 characters
    // long: it buries the lead details this line exists to preserve, and log
    // stores get copied, shared in screenshots and retained far longer than
    // anyone intends. Same reasoning as forwardWebhook.
    const { turnstileToken: _spent, ...recoverable } = lead;
    console.log("[leads] captured (no delivery channel succeeded):", JSON.stringify(recoverable));
  }

  // Only now, with the lead filed, is a download token issued.
  const brochureToken = lead.brochure
    ? await mintBrochureToken(
        lead.brochure,
        brochureSecret(env as Record<string, string | undefined>),
      ).catch(() => "")
    : "";

  return result({
    ok: true,
    notified,
    contacted: crm.contacted,
    dealt: crm.dealt,
    forwarded,
    sheeted,
    ...(brochureToken ? { brochureToken } : {}),
  });
}
