/**
 * recover-leads.mjs — rescue the enquiries Brevo refused while its IP block was on.
 *
 * Between roughly Aug 30 and 2026-12-17, Brevo's "Authorised IPs" feature
 * answered 401 to every call from Vercel's rotating IPs. The pipeline answers
 * 200 regardless — deliberately, so a flaky Brevo never costs a lead — so every
 * one of those visitors saw a thank-you popup and was never contacted.
 *
 * They are not lost. leads.ts writes a last-resort line for exactly this case:
 *
 *   [leads] captured (no delivery channel succeeded): {"name":"…","phone":"…"}
 *
 * This script reads those lines out of a Vercel log export and puts the people
 * into Brevo, using the same contact shape a live lead gets.
 *
 *   npm run leads:recover -- <logfile>              # DRY RUN — shows what it would do
 *   npm run leads:recover -- <logfile> --commit     # actually writes to Brevo
 *   npm run leads:recover -- <logfile> --commit --deals   # also open a CRM deal each
 *
 * Getting the log file: Vercel → your project → Logs → set the time range wide,
 * filter for `captured`, then use the download/export button (or select all and
 * paste into a .txt). Any format works — the parser only looks for the marker.
 *
 * SAFETY
 *   - Dry run is the default. Nothing reaches Brevo without --commit.
 *   - A CSV is always written next to the log file, whether or not you commit,
 *     so you have the list in hand even if the import is refused.
 *   - Re-running is safe: Brevo upserts on email/ext_id, so a contact already
 *     imported is updated, not duplicated.
 *   - No email is ever sent — not to you, not to the enquirer. Three-month-old
 *     alerts would be noise, and mailing people who have heard nothing since
 *     August is your call to make, not a script's.
 *
 * Mirrors the Brevo calls in src/lib/leads.ts (same reason test-brevo.mjs does:
 * Node's type stripping can't follow that file's `.js` import specifiers).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { loadEnv } from "./_env.mjs";

const env = loadEnv();
const args = process.argv.slice(2);
const logPath = args.find((a) => !a.startsWith("--"));
const COMMIT = args.includes("--commit");
const DEALS = args.includes("--deals");

if (!logPath) {
  console.error(`
Usage: npm run leads:recover -- <logfile> [--commit] [--deals]

  <logfile>   Vercel log export containing "[leads] captured" lines
  --commit    Write to Brevo (without it, this is a dry run)
  --deals     Also create a CRM deal per recovered lead
`);
  process.exit(1);
}

const MARKER = "[leads] captured (no delivery channel succeeded):";

/* ───────────────────────────── parsing ───────────────────────────── */

/**
 * Vercel's log viewer truncates long lines, and a copy-paste often brings the
 * truncation with it. A half-line still contains the name and phone — the whole
 * point of the capture — so when JSON.parse fails we salvage fields by regex
 * rather than discarding a real person.
 */
function salvage(fragment) {
  const pick = (key) => {
    const m = fragment.match(new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
    return m ? m[1].replace(/\\"/g, '"') : "";
  };
  const num = (key) => {
    const m = fragment.match(new RegExp(`"${key}"\\s*:\\s*(\\d+)`));
    return m ? Number(m[1]) : undefined;
  };
  const name = pick("name");
  const phone = pick("phone");
  if (!name && !phone) return null;
  return {
    name,
    phone,
    email: pick("email"),
    programInterest: pick("programInterest") || "general",
    audienceType: pick("audienceType"),
    message: pick("message"),
    source: pick("source"),
    leadSource: pick("leadSource"),
    landingPage: pick("landingPage"),
    pagesViewed: num("pagesViewed"),
    visitor: pick("visitor"),
    submittedAt: pick("submittedAt"),
    _partial: true,
  };
}

const raw = readFileSync(logPath, "utf8");
const found = [];
let truncated = 0;
let unreadable = 0;

for (const line of raw.split(/\r?\n/)) {
  const at = line.indexOf(MARKER);
  if (at === -1) continue;
  const json = line.slice(at + MARKER.length).trim();
  try {
    found.push(JSON.parse(json));
  } catch {
    const partial = salvage(json);
    if (partial) {
      found.push(partial);
      truncated++;
    } else {
      unreadable++;
    }
  }
}

/* De-duplicate on phone digits, keeping the earliest submission of each person
   but preferring a complete record over a truncated one. */
const byPerson = new Map();
for (const lead of found) {
  const key = String(lead.phone ?? "").replace(/\D/g, "") || `email:${lead.email}`;
  const seen = byPerson.get(key);
  if (!seen || (seen._partial && !lead._partial)) byPerson.set(key, lead);
}
const leads = [...byPerson.values()].sort((a, b) =>
  String(a.submittedAt ?? "").localeCompare(String(b.submittedAt ?? "")),
);

console.log(`\nRead      ${logPath}`);
console.log(`Captured  ${found.length} lines (${truncated} salvaged from truncated log lines)`);
if (unreadable) console.log(`Skipped   ${unreadable} line(s) too truncated to read a name or phone from`);
console.log(`People    ${leads.length} after removing repeat submissions\n`);

if (!leads.length) {
  console.log("Nothing to recover. Check the log export actually contains 'captured' lines.");
  process.exit(0);
}

/* ───────────────────────────── the CSV ───────────────────────────── */

const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const COLS = ["submittedAt", "name", "phone", "email", "programInterest", "audienceType", "source", "leadSource", "message"];
const csvPath = logPath.replace(/\.[^.]*$/, "") + "-recovered.csv";
writeFileSync(
  csvPath,
  [COLS.join(","), ...leads.map((l) => COLS.map((c) => csvCell(l[c])).join(","))].join("\n"),
  "utf8",
);
console.log(`CSV written: ${csvPath}`);
console.log("(importable into Brevo by hand via Contacts → Import, if you prefer that route)\n");

/* ──────────────────────── mirrored from leads.ts ──────────────────────── */

const isEmail = (v) => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const firstName = (name = "") => name.trim().split(/\s+/)[0] || "there";

function normalisePhone(raw = "") {
  const digits = raw.replace(/[^\d+]/g, "");
  const only = digits.replace(/\D/g, "");
  let e164 = "";
  if (digits.startsWith("+")) e164 = `+${only}`;
  else if (only.length === 10) e164 = `+91${only}`;
  else if (only.length === 12 && only.startsWith("91")) e164 = `+${only}`;
  else if (only) e164 = `+${only}`;
  return only.length >= 10 && only.length <= 15 ? e164 : "";
}

const headers = {
  "api-key": env.BREVO_API_KEY,
  "content-type": "application/json",
  accept: "application/json",
};
const listIds = env.BREVO_LIST_ID ? { listIds: [Number(env.BREVO_LIST_ID)] } : {};

async function upsertContact(lead) {
  const phone = normalisePhone(lead.phone);
  const email = isEmail(lead.email) ? lead.email.trim() : "";
  const identity = email ? { email } : phone ? { ext_id: phone } : null;
  if (!identity) return { ok: false, detail: "no usable email or phone" };

  const attributes = {
    FIRSTNAME: firstName(lead.name),
    SMS: phone,
    WHATSAPP: phone,
    PROGRAM: lead.programInterest ?? "general",
    AUDIENCE: lead.audienceType ?? "",
    SOURCE: lead.source ?? "",
    LEAD_SOURCE: lead.leadSource ?? "Direct",
    LANDING_PAGE: lead.landingPage ?? "",
    PAGES_VIEWED: lead.pagesViewed ?? 1,
    VISITOR: lead.visitor ?? "new",
    /* Marks the rescued cohort so you can segment them in Brevo — these people
       enquired months ago and never heard back, which changes how you contact them. */
    RECOVERED: lead.submittedAt || "unknown date",
  };

  let res = await fetch("https://api.brevo.com/v3/contacts", {
    method: "POST",
    headers,
    body: JSON.stringify({ ...identity, attributes, updateEnabled: true, ...listIds }),
  });

  /* Brevo refuses to put one phone on two contacts — same branch leads.ts has. */
  if (res.status === 400 && phone) {
    const err = await res.json().catch(() => null);
    if (err?.code !== "duplicate_parameter") {
      return { ok: false, detail: `400 ${JSON.stringify(err).slice(0, 120)}` };
    }
    const byPhone = await fetch(
      `https://api.brevo.com/v3/contacts/${encodeURIComponent(phone)}?identifierType=phone_id`,
      { headers },
    );
    if (!byPhone.ok) return { ok: false, detail: `lookup ${byPhone.status}` };
    const existing = await byPhone.json().catch(() => null);
    if (!existing?.id) return { ok: false, detail: "phone lookup returned no id" };
    const merged = { ...attributes };
    delete merged.SMS;
    delete merged.WHATSAPP;
    await fetch(`https://api.brevo.com/v3/contacts/${existing.id}`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ attributes: merged, ...listIds }),
    });
    return { ok: true, id: existing.id, detail: "merged onto existing contact" };
  }

  if (!res.ok && res.status !== 204) {
    return { ok: false, detail: `${res.status} ${(await res.text().catch(() => "")).slice(0, 120)}` };
  }

  const ident = email || phone;
  const look = await fetch(
    `https://api.brevo.com/v3/contacts/${encodeURIComponent(ident)}?identifierType=${email ? "email_id" : "ext_id"}`,
    { headers },
  );
  const body = look.ok ? await look.json().catch(() => null) : null;
  return { ok: true, id: body?.id, detail: "created or updated" };
}

async function createDeal(lead, contactId) {
  const notes = [
    `RECOVERED from Vercel logs — originally submitted ${lead.submittedAt || "date unknown"}`,
    `Brevo was refusing API calls at the time, so this lead was never contacted.`,
    ``,
    `Phone: ${lead.phone ?? ""}`,
    `Email: ${lead.email || "—"}`,
    `Programme: ${lead.programInterest ?? "general"}`,
    `Audience: ${lead.audienceType ?? "—"}`,
    `Message: ${lead.message || "—"}`,
    `Converted on: ${lead.source ?? "—"}`,
  ].join("\n");

  const post = (withPipeline) =>
    fetch("https://api.brevo.com/v3/crm/deals", {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: `${lead.name || "Unknown"} — ${lead.programInterest ?? "general"} (recovered)`,
        attributes: {
          ...(withPipeline && env.BREVO_PIPELINE_ID ? { pipeline: env.BREVO_PIPELINE_ID } : {}),
          ...(withPipeline && env.BREVO_STAGE_ID ? { deal_stage: env.BREVO_STAGE_ID } : {}),
          deal_description: notes,
        },
        ...(contactId ? { linkedContactsIds: [contactId] } : {}),
      }),
    });

  let res = await post(true);
  if (res.status === 400 && (env.BREVO_PIPELINE_ID || env.BREVO_STAGE_ID)) res = await post(false);
  return res.ok;
}

/* ───────────────────────────── run ───────────────────────────── */

const pad = (s, n) => String(s ?? "").slice(0, n).padEnd(n);
console.log(`${pad("Submitted", 20)} ${pad("Name", 22)} ${pad("Phone", 15)} ${pad("Programme", 24)} Result`);
console.log("-".repeat(100));

if (!COMMIT) {
  for (const l of leads) {
    console.log(
      `${pad(l.submittedAt, 20)} ${pad(l.name, 22)} ${pad(l.phone, 15)} ${pad(l.programInterest, 24)} would import${l._partial ? " (from a truncated line)" : ""}`,
    );
  }
  console.log(`\nDRY RUN — nothing was sent to Brevo.`);
  console.log(`Re-run with --commit to import these ${leads.length} people.`);
  process.exit(0);
}

if (!env.BREVO_API_KEY) {
  console.error("\nBREVO_API_KEY is not set. Put it in .dev.vars (copy .dev.vars.example) and retry.");
  process.exit(1);
}

let ok = 0;
let failed = 0;
for (const l of leads) {
  let line = `${pad(l.submittedAt, 20)} ${pad(l.name, 22)} ${pad(l.phone, 15)} ${pad(l.programInterest, 24)} `;
  try {
    const r = await upsertContact(l);
    if (r.ok) {
      ok++;
      line += `contact ok (${r.detail})`;
      if (DEALS && r.id) line += (await createDeal(l, r.id)) ? " + deal" : " + DEAL FAILED";
    } else {
      failed++;
      line += `FAILED — ${r.detail}`;
    }
  } catch (err) {
    failed++;
    line += `FAILED — ${String(err).slice(0, 80)}`;
  }
  console.log(line);
  await new Promise((r) => setTimeout(r, 120)); // stay under Brevo's rate limit
}

console.log(`\n${ok} recovered into Brevo${env.BREVO_LIST_ID ? ` (list ${env.BREVO_LIST_ID})` : ""}, ${failed} failed.`);
if (ok) console.log(`They carry a RECOVERED attribute holding the original enquiry date, so you can segment them.`);
