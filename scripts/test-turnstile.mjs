/**
 * node scripts/test-turnstile.mjs  (or: npm run test:turnstile)
 *
 * Exercises src/lib/turnstile.ts. The point of this file is the FAIL-OPEN
 * paths: a missing secret and an unreachable Cloudflare must both let the lead
 * through, because losing a real enquiry costs this business far more than
 * letting one spam message past a screen that still has eleven other checks in
 * src/lib/spam.ts. Those two cases are easy to break with a well-meaning tidy-up
 * and impossible to notice in production — the symptom is silence.
 *
 * Node 24 runs the TypeScript directly (type stripping), so there is nothing to
 * build and no test framework to install. `fetch` is stubbed per case; the real
 * Cloudflare endpoint is never called.
 */
import { verifyTurnstile, TURNSTILE_MESSAGE } from "../src/lib/turnstile.ts";

let pass = 0;
let fail = 0;
const realFetch = globalThis.fetch;

function report(label, ok, detail) {
  if (ok) {
    pass++;
    console.log(`  ok    ${label}${detail ? "  -> " + detail : ""}`);
  } else {
    fail++;
    console.log(`  FAIL  ${label}${detail ? "  -> " + detail : ""}`);
  }
}

/** Replace fetch for one case. `impl` receives (url, init). */
function withFetch(impl, run) {
  globalThis.fetch = impl;
  return run().finally(() => {
    globalThis.fetch = realFetch;
  });
}

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

/** Fetch must never be called at all in the short-circuit cases. */
const explode = () => {
  throw new Error("fetch should not have been called");
};

console.log("\nTURNSTILE VERIFICATION\n");

console.log("Fail-open: configuration missing or Cloudflare unreachable");

await withFetch(explode, async () => {
  const r = await verifyTurnstile("any-token", undefined);
  report("no secret configured -> allowed, skipped", r.ok === true && r.skipped === true);
});

await withFetch(explode, async () => {
  const r = await verifyTurnstile("any-token", "");
  report("blank secret -> allowed, skipped", r.ok === true && r.skipped === true);
});

await withFetch(
  async () => {
    throw new Error("network down");
  },
  async () => {
    const r = await verifyTurnstile("tok", "secret");
    report("Cloudflare unreachable -> allowed, skipped", r.ok === true && r.skipped === true);
  },
);

await withFetch(
  async () => jsonResponse({}, 502),
  async () => {
    const r = await verifyTurnstile("tok", "secret");
    report("Cloudflare 502 -> allowed, skipped", r.ok === true && r.skipped === true);
  },
);

await withFetch(
  async () => ({ ok: true, status: 200, json: async () => { throw new Error("not json"); } }),
  async () => {
    const r = await verifyTurnstile("tok", "secret");
    report("Cloudflare returns non-JSON -> allowed, skipped", r.ok === true && r.skipped === true);
  },
);

console.log("\nRejected: secret is set and the token does not hold up");

await withFetch(explode, async () => {
  const r = await verifyTurnstile(undefined, "secret");
  report(
    "no token -> rejected without calling Cloudflare",
    r.ok === false && r.reason === "missing-token" && r.message === TURNSTILE_MESSAGE,
    r.ok === false ? r.reason : "allowed",
  );
});

await withFetch(explode, async () => {
  const r = await verifyTurnstile("", "secret");
  report("empty token -> rejected", r.ok === false && r.reason === "missing-token");
});

await withFetch(explode, async () => {
  const r = await verifyTurnstile(12345, "secret");
  report("non-string token -> rejected", r.ok === false && r.reason === "missing-token");
});

await withFetch(explode, async () => {
  const r = await verifyTurnstile("x".repeat(2049), "secret");
  report(
    "oversized token -> rejected without calling Cloudflare",
    r.ok === false && r.reason === "oversized-token",
    r.ok === false ? r.reason : "allowed",
  );
});

await withFetch(
  async () => jsonResponse({ success: false, "error-codes": ["invalid-input-response"] }),
  async () => {
    const r = await verifyTurnstile("forged", "secret");
    report(
      "forged token -> rejected, reason logged",
      r.ok === false && r.reason === "invalid-input-response",
      r.ok === false ? r.reason : "allowed",
    );
  },
);

await withFetch(
  async () => jsonResponse({ success: false, "error-codes": ["timeout-or-duplicate"] }),
  async () => {
    const r = await verifyTurnstile("reused", "secret");
    report(
      "reused token -> rejected (single-use)",
      r.ok === false && r.reason === "timeout-or-duplicate",
    );
  },
);

await withFetch(
  async () => jsonResponse({ success: false }),
  async () => {
    const r = await verifyTurnstile("tok", "secret");
    report("failure with no error-codes -> rejected as unknown", r.ok === false && r.reason === "unknown");
  },
);

console.log("\nAccepted, and what gets sent to Cloudflare");

await withFetch(
  async () => jsonResponse({ success: true }),
  async () => {
    const r = await verifyTurnstile("good", "secret");
    report("valid token -> allowed, not skipped", r.ok === true && r.skipped === false);
  },
);

let sent = null;
await withFetch(
  async (_url, init) => {
    sent = new URLSearchParams(init.body);
    return jsonResponse({ success: true });
  },
  async () => {
    await verifyTurnstile("good", "s3cret", "203.0.113.9");
    report(
      "secret, response and remoteip all forwarded",
      sent.get("secret") === "s3cret" &&
        sent.get("response") === "good" &&
        sent.get("remoteip") === "203.0.113.9",
      sent ? [...sent.keys()].join(",") : "nothing sent",
    );
  },
);

sent = null;
await withFetch(
  async (_url, init) => {
    sent = new URLSearchParams(init.body);
    return jsonResponse({ success: true });
  },
  async () => {
    await verifyTurnstile("good", "s3cret");
    report(
      "no IP available -> remoteip omitted, not sent blank",
      !sent.has("remoteip"),
      sent ? [...sent.keys()].join(",") : "nothing sent",
    );
  },
);

let calledUrl = "";
await withFetch(
  async (url) => {
    calledUrl = String(url);
    return jsonResponse({ success: true });
  },
  async () => {
    await verifyTurnstile("good", "s3cret");
    report(
      "posts to Cloudflare siteverify",
      calledUrl === "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      calledUrl,
    );
  },
);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail === 0 ? 0 : 1);
