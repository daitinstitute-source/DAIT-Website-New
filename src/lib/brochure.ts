/**
 * Signed, short-lived tokens for the brochure download.
 *
 * The PDFs used to sit in public/downloads/ with their paths written into the
 * page source, so the "details form" in front of them was decoration — anyone
 * could read the URL and take the file. They now live outside the web root in
 * assets/brochures/ and are only reachable through /api/brochure, which
 * demands one of these tokens.
 *
 * A token is minted by /api/leads ONLY after a lead has actually been filed,
 * which is what makes the gate real: no form, no token, no file.
 *
 * Web Crypto rather than node:crypto, so the same code runs on Vercel and on
 * Cloudflare Workers — the repo's rule that the host stays swappable.
 *
 * This keeps an honest person honest. Someone who fills the form and then
 * passes the file around is not stopped by anything we can do server-side, and
 * should not be: it is a brochure, not a credential.
 */

export type BrochureLang = "en" | "mr";

/**
 * What is being downloaded: a language (the institute brochure) or a program
 * slug (that course's own brochure).
 */
export type BrochureDoc = string;

/**
 * A doc id becomes part of a filesystem path, and it arrives from a form field
 * the visitor controls. This is the only thing standing between that field and
 * `assets/brochures/../../.env`, so it is deliberately a strict allowlist of
 * characters rather than a blocklist of bad ones: no dots, no slashes, no
 * backslashes, no encoded anything. Unrecognised input degrades to the English
 * institute brochure rather than erroring, because a visitor who has just
 * handed over their phone number should still get a PDF.
 *
 * Normalising happens at MINT time, so the signed token can only ever carry a
 * value that has already passed through here.
 */
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;

export function normaliseBrochureDoc(raw: unknown): BrochureDoc {
  const v = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (v === "mr") return "mr";
  if (v === "" || v === "en") return "en";
  return SLUG_RE.test(v) ? v : "en";
}

/** Fifteen minutes: long enough to download, short enough to be worthless if shared. */
const TTL_MS = 15 * 60 * 1000;

const enc = new TextEncoder();

const b64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/**
 * Returns Uint8Array<ArrayBuffer> explicitly, not the default
 * Uint8Array<ArrayBufferLike>. crypto.subtle wants a BufferSource backed by a
 * real ArrayBuffer, and `Uint8Array.from` widens to include SharedArrayBuffer,
 * which does not satisfy it.
 */
const unb64url = (s: string): Uint8Array<ArrayBuffer> => {
  const pad = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(pad + "=".repeat((4 - (pad.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/**
 * The signing secret.
 *
 * BROCHURE_SECRET is the right thing to set. Falling back to BREVO_API_KEY
 * means the gate works the moment this deploys instead of breaking every
 * download until someone adds a variable — the key is only ever used to sign
 * locally and never leaves the server. Returns "" when neither exists, and the
 * caller must treat that as "refuse", never as "allow".
 */
export const brochureSecret = (env: Record<string, string | undefined>): string =>
  env.BROCHURE_SECRET || env.BREVO_API_KEY || "";

/** `<payload>.<signature>`, both base64url. */
export async function mintBrochureToken(
  doc: BrochureDoc,
  secret: string,
): Promise<string> {
  if (!secret) return "";
  const payload = b64url(
    enc.encode(JSON.stringify({ d: normaliseBrochureDoc(doc), e: Date.now() + TTL_MS })),
  );
  const sig = await crypto.subtle.sign("HMAC", await key(secret), enc.encode(payload));
  return `${payload}.${b64url(new Uint8Array(sig))}`;
}

export interface TokenCheck {
  ok: boolean;
  doc?: BrochureDoc;
  reason?: "missing" | "malformed" | "bad-signature" | "expired";
}

/** Verify signature first, then expiry — never trust the payload before the signature. */
export async function verifyBrochureToken(
  token: string,
  secret: string,
): Promise<TokenCheck> {
  if (!secret || !token) return { ok: false, reason: "missing" };

  const [payload, sig] = token.split(".");
  if (!payload || !sig) return { ok: false, reason: "malformed" };

  let valid = false;
  try {
    valid = await crypto.subtle.verify(
      "HMAC",
      await key(secret),
      unb64url(sig),
      enc.encode(payload),
    );
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (!valid) return { ok: false, reason: "bad-signature" };

  try {
    // `d` is the current field; `l` is read too so tokens minted before
    // per-course brochures existed still resolve during the rollout window.
    const { d, l, e } = JSON.parse(new TextDecoder().decode(unb64url(payload)));
    if (typeof e !== "number" || Date.now() > e) return { ok: false, reason: "expired" };
    return { ok: true, doc: normaliseBrochureDoc(d ?? l) };
  } catch {
    return { ok: false, reason: "malformed" };
  }
}

/** The institute brochure, per language. Outside public/ on purpose. */
export const BROCHURE_FILES: Record<BrochureLang, string> = {
  en: "assets/brochures/dait-institute-brochure.pdf",
  mr: "assets/brochures/dait-institute-brochure-marathi.pdf",
};

/** What the browser should call the downloaded institute brochure. */
export const BROCHURE_FILENAMES: Record<BrochureLang, string> = {
  en: "DAIT-Institute-Brochure.pdf",
  mr: "DAIT-Institute-Brochure-Marathi.pdf",
};

/**
 * Where a course's own brochure lives. One file per program slug, dropped in
 * beside the institute ones; `functions.includeFiles` in vercel.json already
 * globs the whole folder, so a new PDF needs no config change.
 *
 * Safe to interpolate because `doc` has been through normaliseBrochureDoc.
 */
export const programBrochureFile = (doc: BrochureDoc): string =>
  `assets/brochures/${doc}.pdf`;

/** "data-analytics-course-sambhaji-nagar" → "DAIT-Data-Analytics-Course-Brochure.pdf" */
export function programBrochureFilename(doc: BrochureDoc): string {
  const words = doc
    .replace(/-sambhaji-nagar$/, "")
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1));
  return `DAIT-${words.join("-")}-Brochure.pdf`;
}
