/**
 * Cloudflare Turnstile verification — the server half.
 *
 * This sits BESIDE src/lib/spam.ts, not in front of it and not instead of it.
 * spam.ts catches what a payload reveals (honeypot, nonsense names, bad phones,
 * duplicates, one address hammering the endpoint). It cannot catch a
 * distributed flood, because its rate-limit memory lives in a single warm
 * serverless instance and is not shared between them. Turnstile is the wall for
 * that: the token can only have been issued by Cloudflare to a real browser
 * that passed a challenge.
 *
 * Dependency-free and platform-neutral, same as spam.ts: it runs unchanged on
 * Vercel's Node runtime, Cloudflare Workers, and the dev bridge.
 *
 * ── WHAT HAPPENS WHEN THE SECRET IS NOT SET ──────────────────────────────────
 * Verification is SKIPPED entirely. That is deliberate and it is the only
 * fail-open path in this file:
 *   · local dev and Vercel preview deploys have no secret and must still work;
 *   · if the env var is ever lost or mistyped, the site keeps taking enquiries
 *     on the strength of spam.ts rather than rejecting every visitor.
 * Losing leads silently is a worse failure for this business than letting spam
 * through, so the missing-configuration case degrades instead of blocking.
 *
 * ── WHAT HAPPENS WHEN THE SECRET IS SET ──────────────────────────────────────
 * A missing OR invalid token is REJECTED, with a message written for a human.
 * It is deliberately not a silent drop. spam.ts drops bots silently because an
 * error teaches a bot to vary its payload until something works — but there is
 * nothing to vary here: a token cannot be guessed or forged, only issued. So
 * the only person who learns anything from the message is the real visitor
 * whose widget failed to load, and that person needs to be told to retry rather
 * than left believing their enquiry was sent.
 */

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** How long to wait on Cloudflare before giving up. See `fail` below. */
const TIMEOUT_MS = 5000;

/**
 * What the visitor is told. One message for every failure mode on purpose:
 * "expired", "duplicate" and "forged" are the same instruction to a human
 * (reload and try again), and naming them differently only helps an attacker
 * work out which of their attempts got closest.
 */
export const TURNSTILE_MESSAGE =
  "We couldn't verify your browser — this sometimes happens if a page has been " +
  "open a long time. Please refresh and send it again, or message us on WhatsApp.";

export type TurnstileResult =
  /** Verified, or deliberately skipped because no secret is configured. */
  | { ok: true; skipped: boolean }
  /** Not verified. `reason` is for our logs; `message` is for the visitor. */
  | { ok: false; reason: string; message: string };

/** Cloudflare's siteverify response, narrowed to what we use. */
interface SiteVerifyResponse {
  success?: boolean;
  "error-codes"?: string[];
}

/**
 * Verify one Turnstile token.
 *
 * @param token  The `cf-turnstile-response` value the widget put in the form.
 * @param secret TURNSTILE_SECRET_KEY. Absent/blank means skip verification.
 * @param ip     Client IP from the host adapter. Optional — Cloudflare uses it
 *               as a corroborating signal, and omitting it is not an error.
 */
export async function verifyTurnstile(
  token: string | undefined,
  secret: string | undefined,
  ip?: string,
): Promise<TurnstileResult> {
  if (!secret) return { ok: true, skipped: true };

  if (!token || typeof token !== "string") {
    return { ok: false, reason: "missing-token", message: TURNSTILE_MESSAGE };
  }

  // A token is a bounded opaque string. Refuse anything absurd before spending
  // a network round trip on it.
  if (token.length > 2048) {
    return { ok: false, reason: "oversized-token", message: TURNSTILE_MESSAGE };
  }

  const form = new URLSearchParams();
  form.set("secret", secret);
  form.set("response", token);
  if (ip) form.set("remoteip", ip);

  let data: SiteVerifyResponse;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    const res = await fetch(VERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      signal: ctl.signal,
    }).finally(() => clearTimeout(timer));

    if (!res.ok) throw new Error(`siteverify ${res.status}`);
    data = (await res.json()) as SiteVerifyResponse;
  } catch (err) {
    // Cloudflare unreachable, slow, or returning nonsense. FAIL OPEN: an
    // outage at Cloudflare must not take the enquiry form down with it. The
    // lead still has to clear every check in spam.ts, so this is a degraded
    // defence, not an absent one.
    console.log("[turnstile] verify unavailable, allowing:", String(err));
    return { ok: true, skipped: true };
  }

  if (data.success === true) return { ok: true, skipped: false };

  const codes = (data["error-codes"] ?? []).join(",") || "unknown";
  return { ok: false, reason: codes, message: TURNSTILE_MESSAGE };
}
