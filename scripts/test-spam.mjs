/**
 * node scripts/test-spam.mjs  (or: npm run test:spam)
 *
 * Exercises the lead screen in src/lib/spam.ts against the cases that matter —
 * every bot shape it is supposed to stop, and, more importantly, every real
 * enquiry it must NOT stop. A spam filter that quietly eats genuine leads is
 * worse than no filter: nobody ever finds out.
 *
 * Node 24 runs the TypeScript directly (type stripping), so there is nothing
 * to build and no test framework to install.
 */
import { screenLead, resetSpamMemory } from "../src/lib/spam.ts";

let pass = 0;
let fail = 0;

/** `expected` is the action; `ip` is optional so most cases skip rate limiting. */
function check(label, lead, expected, ctx = {}) {
  const got = screenLead(lead, ctx);
  const ok = got.action === expected;
  if (ok) {
    pass++;
    console.log(`  ok    ${label}  -> ${got.action}${got.reason ? " (" + got.reason + ")" : ""}`);
  } else {
    fail++;
    console.log(
      `  FAIL  ${label}  -> expected ${expected}, got ${got.action}` +
        `${got.reason ? " (" + got.reason + ")" : ""}`,
    );
  }
}

const human = {
  name: "Rahul Deshmukh",
  phone: "9823045671",
  email: "rahul@example.com",
  message: "I am a working professional, interested in weekend batches.",
  source: "/contact/",
  timeOnSiteSec: 95,
};

console.log("\nREAL ENQUIRIES — these must all be accepted\n");
resetSpamMemory();
check("plain enquiry", human, "accept");
resetSpamMemory();
check("phone only, no email or message", { name: "Sneha P", phone: "7012345678" }, "accept");
resetSpamMemory();
check("+91 prefixed", { ...human, phone: "+91 98765 43210" }, "accept");
resetSpamMemory();
check("leading zero", { ...human, phone: "09876543210" }, "accept");
resetSpamMemory();
check("NRI, UAE number", { ...human, phone: "+971 50 123 4567" }, "accept");
resetSpamMemory();
check("two-letter name", { ...human, name: "Li" }, "accept");
resetSpamMemory();
check("Marathi name", { ...human, name: "अमोल ढाकणे" }, "accept");
resetSpamMemory();
check("one link in message (their LinkedIn)", {
  ...human,
  message: "My profile is https://linkedin.com/in/example — can I get the syllabus?",
}, "accept");
resetSpamMemory();
check("tracker never ran (privacy mode)", { ...human, timeOnSiteSec: undefined }, "accept");
// The regression this suite missed. The forms computed `Number(s.start) || Date.now()`,
// so a visitor with no session record — cookie banner set to "Essential only", or
// sessionStorage blocked — sent a measured-looking 0 and was dropped as too fast,
// behind a thank-you popup. The suite tested undefined and 0.4 and never 0, which
// is the only value the live forms actually produced in that state.
resetSpamMemory();
check("consent refused, so time reads zero", { ...human, timeOnSiteSec: 0 }, "accept");
resetSpamMemory();
check("zero from the brochure form too", { ...human, source: "/", timeOnSiteSec: 0 }, "accept");
resetSpamMemory();
check("long but legitimate message", { ...human, message: "x".repeat(1999) }, "accept");

console.log("\nBOTS AND JUNK — dropped silently, caller still sees 200\n");
resetSpamMemory();
check("honeypot filled", { ...human, company: "Acme Corp" }, "drop");
resetSpamMemory();
check("two links in message", {
  ...human,
  message: "visit https://spam.example and http://more.example now",
}, "drop");
resetSpamMemory();
check("BBCode link", { ...human, message: "[url=http://spam.example]cheap[/url]" }, "drop");
resetSpamMemory();
check("link in the name field", { ...human, name: "http://spam.example" }, "drop");
resetSpamMemory();
check("header injection in email", { ...human, email: "a@b.com\r\nBcc: victim@x.com" }, "drop");
resetSpamMemory();
check("submitted in under two seconds", { ...human, timeOnSiteSec: 0.4 }, "drop");

console.log("\nHUMAN MISTAKES — rejected with something they can act on\n");
resetSpamMemory();
check("no name", { ...human, name: "" }, "reject");
resetSpamMemory();
check("no phone", { ...human, phone: "" }, "reject");
resetSpamMemory();
check("single-letter name", { ...human, name: "x" }, "reject");
resetSpamMemory();
check("repeated-character name", { ...human, name: "aaaaaa" }, "reject");
resetSpamMemory();
check("phone too short", { ...human, phone: "12345" }, "reject");
resetSpamMemory();
check("filler phone 9999999999", { ...human, phone: "9999999999" }, "reject");
resetSpamMemory();
// 1234567890 is caught by the 6-9 rule, not by a run-of-digits check —
// see the note in spam.ts for why there is no such check.
check("phone starting with 1", { ...human, phone: "1234567890" }, "reject");
resetSpamMemory();
check("the canonical example number is a REAL number", { ...human, phone: "9876543210" }, "accept");
resetSpamMemory();
check("Indian number starting 5", { ...human, phone: "5876543210" }, "reject");
resetSpamMemory();
check("message over the cap", { ...human, message: "x".repeat(2001) }, "reject");

console.log("\nDUPLICATES — the second one is dropped, not filed twice\n");
resetSpamMemory();
check("first submission", human, "accept");
check("same phone, same form, immediately after", human, "drop");
check("same phone from a different form", { ...human, source: "/programs/" }, "accept");

console.log("\nRATE LIMIT — six submissions from one IP inside the window\n");
resetSpamMemory();
for (let i = 1; i <= 5; i++) {
  check(`#${i} from 1.2.3.4`, { ...human, phone: `98765432${10 + i}` }, "accept", { ip: "1.2.3.4" });
}
check("#6 from 1.2.3.4", { ...human, phone: "9876543299" }, "reject", { ip: "1.2.3.4" });
check("#1 from a different IP", { ...human, phone: "9876543288" }, "accept", { ip: "5.6.7.8" });

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail === 0 ? 0 : 1);
