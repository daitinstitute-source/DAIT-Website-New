/**
 * leads-sheet.gs — the institute's own lead ledger, in Google Sheets.
 *
 * This file does not run here. It is Google Apps Script, pasted into the
 * Sheet that receives the leads, and it is kept in the repo for one reason:
 * a script that exists only inside one person's Google account is a script
 * nobody can review, restore or hand over. Treat this file as the source of
 * truth and re-paste it when it changes.
 *
 * WHY THIS AND NOT THE SHEETS API
 * The official route needs a Google Cloud project, a service account, and an
 * RSA private key in Vercel's environment. A script bound to the Sheet already
 * runs as the Sheet's owner, so no key leaves Google at all. The only secret
 * involved is one we invent, and the worst an attacker can do with it is add
 * junk rows to one spreadsheet.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * SETUP, once
 *
 *  1. Create the Google Sheet that will hold the leads. Nothing else goes in
 *     it — no notes tab, no manual edits to column order.
 *  2. Extensions → Apps Script. Delete whatever is in Code.gs and paste this
 *     whole file.
 *     If that menu fails with "Sorry, unable to open the file at present",
 *     more than one Google account is signed in. Open the Sheet in an
 *     Incognito window with only the owner account, or take the standalone
 *     route described at SHEET_ID below.
 *  3. Generate a long random secret and put it in SECRET below. Do NOT reuse a
 *     password you have anywhere else. On Windows, in Git Bash:
 *         openssl rand -hex 24
 *  4. Save, then Deploy → New deployment → gear icon → Web app.
 *         Description:    DAIT lead ledger
 *         Execute as:     Me
 *         Who has access: Anyone
 *     "Anyone" is required — Vercel is not signed into Google. The SECRET
 *     check below is what actually protects it.
 *  5. Authorise when prompted. Google will warn that the app is unverified;
 *     that is expected for your own script. Advanced → Go to (unsafe).
 *  6. Copy the Web app URL. It ends in /exec.
 *  7. In Vercel → Project → Settings → Environment Variables, add BOTH, scoped
 *     to Production (and Preview if you want test leads captured too):
 *         SHEET_WEBHOOK_URL     = the /exec URL
 *         SHEET_WEBHOOK_SECRET  = the same secret as SECRET below
 *     Redeploy. Env var changes do not reach a running deployment.
 *
 * CHANGING THE SCRIPT LATER
 * Deploy → Manage deployments → edit the existing one → Version: New version.
 * Creating a brand-new deployment issues a DIFFERENT /exec URL and the old one
 * keeps serving the old code, which is the usual way this silently stops
 * working after an edit.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * WHAT IT WRITES
 * One row per lead, newest at the top, into a tab named "Leads". The header
 * row is created on first use and frozen. COLUMNS is the contract: add to the
 * end, never reorder, or historical rows stop lining up with their headers.
 */

/** Must match SHEET_WEBHOOK_SECRET in Vercel. Replace before deploying. */
var SECRET = 'PASTE_YOUR_GENERATED_SECRET_HERE';

/** The tab holding every lead. Created automatically if missing. */
var TAB = 'Leads';

/**
 * Leave BLANK for the normal setup, where this script is bound to the Sheet
 * (Extensions → Apps Script) and finds it on its own.
 *
 * Fill it in only if you had to create a STANDALONE project instead, at
 * script.google.com → New project. That route exists because
 * "Extensions → Apps Script" can fail with "Sorry, unable to open the file at
 * present" when more than one Google account is signed in: the editor opens
 * under the default account and the Sheet belongs to a different one.
 *
 * The ID is the long string in the Sheet's own URL, between /d/ and /edit:
 *   docs.google.com/spreadsheets/d/<THIS PART>/edit
 *
 * A standalone script is not automatically trusted with a Sheet the way a
 * bound one is, so run testWrite() once from the editor and approve the
 * permission prompt before deploying anything.
 */
var SHEET_ID = '';

/** The workbook this script writes to, whichever way it was set up. */
function getBook() {
  if (SHEET_ID) return SpreadsheetApp.openById(SHEET_ID);
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) {
    throw new Error('No spreadsheet found. If this is a standalone script, set SHEET_ID.');
  }
  return active;
}

/**
 * Run once from the editor (Run → testWrite) to trigger the permission prompt
 * and prove the script can reach the Sheet, before any deployment exists.
 * It writes one row, which you should then delete.
 */
function testWrite() {
  writeRow({
    name: 'Setup test — delete this row',
    phone: '+910000000000',
    programInterest: 'setup-check',
    source: '/apps-script-test',
  });
  Logger.log('Wrote a test row to the ' + TAB + ' tab of: ' + getBook().getUrl());
}

/**
 * Column order, and the header text for each. Append-only: a lead written in
 * January must still line up with its headers in December.
 *
 * `key` is the field name on the wire — see LeadPayload in src/lib/leads.ts.
 * Those names are a contract shared with the forms; do not rename them here
 * hoping the sheet will follow.
 */
var COLUMNS = [
  { key: '_received', header: 'Received (IST)' },
  { key: '_month', header: 'Month' },
  { key: 'name', header: 'Name' },
  { key: 'phone', header: 'Phone' },
  { key: 'email', header: 'Email' },
  { key: 'programInterest', header: 'Enquiry for' },
  { key: 'audienceType', header: 'Audience' },
  { key: 'message', header: 'Message' },
  { key: 'source', header: 'Page submitted on' },
  { key: 'form', header: 'Form' },
  { key: 'leadSource', header: 'Traffic source' },
  { key: 'landingPage', header: 'Landing page' },
  { key: 'referrer', header: 'Referrer' },
  { key: 'pagesViewed', header: 'Pages viewed' },
  { key: 'timeOnSiteSec', header: 'Seconds on site' },
  { key: 'visitor', header: 'New or returning' },
  { key: 'visitNumber', header: 'Visit number' },
  { key: 'submittedAt', header: 'Submitted at (UTC)' },
  { key: 'extra', header: 'Extra' },
];

/** Columns that must be plain text, or Sheets mangles them. */
var TEXT_COLUMNS = ['Phone', 'Month'];

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return reply({ ok: false, error: 'empty body' });
    }

    var payload = JSON.parse(e.postData.contents);

    // Constant-ish time is overkill for a 48-character hex string over TLS,
    // but a length check first costs nothing and avoids leaking length.
    if (
      !payload.secret ||
      payload.secret.length !== SECRET.length ||
      payload.secret !== SECRET
    ) {
      return reply({ ok: false, error: 'bad secret' });
    }

    var lead = payload.lead || {};

    // One writer at a time. Two leads arriving together would otherwise both
    // read "insert at row 2" and one would overwrite the other.
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      writeRow(lead);
    } finally {
      lock.releaseLock();
    }

    return reply({ ok: true });
  } catch (err) {
    // Apps Script answers 200 even when this throws, so the site cannot read
    // the status code to tell. It checks for "ok":true in the body instead,
    // which is why this returns a shaped failure rather than rethrowing.
    return reply({ ok: false, error: String(err) });
  }
}

/** A GET is useful for checking the deployment is alive from a browser. */
function doGet() {
  return reply({ ok: true, service: 'DAIT lead ledger', note: 'POST leads here' });
}

function writeRow(lead) {
  var ss = getBook();
  var sheet = ss.getSheetByName(TAB) || ss.insertSheet(TAB);

  var headers = COLUMNS.map(function (c) { return c.header; });

  // First use, or someone deleted the header row.
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    var head = sheet.getRange(1, 1, 1, headers.length);
    head.setFontWeight('bold');
    head.setBackground('#0e3480');
    head.setFontColor('#ffffff');
    sheet.setFrozenRows(1);

    // Phone numbers lose a leading + and long numbers turn into scientific
    // notation the moment Sheets decides they are numeric. Forcing the column
    // to plain text up front is the only reliable fix.
    for (var t = 0; t < TEXT_COLUMNS.length; t++) {
      var idx = headers.indexOf(TEXT_COLUMNS[t]);
      if (idx !== -1) {
        sheet.getRange(2, idx + 1, sheet.getMaxRows() - 1, 1).setNumberFormat('@');
      }
    }
  }

  var now = new Date();
  var tz = 'Asia/Kolkata';
  lead._received = Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm:ss');
  lead._month = Utilities.formatDate(now, tz, 'yyyy-MM');

  var row = COLUMNS.map(function (c) {
    var v = lead[c.key];
    if (v === undefined || v === null) return '';
    // A leading =, + or - makes Sheets treat a value as a formula. A phone
    // number starting "+91" is the common case; a message starting "=" is the
    // dangerous one, because a spreadsheet that evaluates visitor input is a
    // CSV-injection hole waiting for whoever opens the export.
    if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v;
    return v;
  });

  // Newest first: a ledger nobody has to scroll to the bottom of.
  sheet.insertRowAfter(1);
  sheet.getRange(2, 1, 1, row.length).setValues([row]);
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

/* ───────────────────────────────────────────────────────────────────────────
 * OPTIONAL: the monthly Excel, emailed to you automatically.
 *
 * You can already get it by hand at any time — filter the Month column, then
 * File → Download → Microsoft Excel (.xlsx). This is for not having to
 * remember.
 *
 * It is deliberately NOT wired up by default: a script that starts emailing
 * on its own because someone pasted a file is a bad surprise. To enable it:
 *
 *   1. Set MONTHLY_REPORT_TO below to the address that should receive it.
 *   2. In Apps Script: Triggers (clock icon) → Add trigger
 *        Function:        emailMonthlyExport
 *        Event source:    Time-driven
 *        Type:            Month timer
 *        Day of month:    1
 *        Time of day:     whatever suits
 *
 * It exports the WHOLE workbook as one .xlsx, which is the only export Drive
 * offers; the Month column is what you filter on once it is open. Sending the
 * whole ledger each month is also a quiet off-site backup of every lead you
 * have ever received.
 * ────────────────────────────────────────────────────────────────────────── */

var MONTHLY_REPORT_TO = '';

function emailMonthlyExport() {
  if (!MONTHLY_REPORT_TO) {
    throw new Error('Set MONTHLY_REPORT_TO before enabling the monthly trigger.');
  }

  var ss = getBook();
  var tz = 'Asia/Kolkata';

  // The month that just ended, not the one we are in — this runs on the 1st.
  var lastMonth = new Date();
  lastMonth.setDate(1);
  lastMonth.setMonth(lastMonth.getMonth() - 1);
  var label = Utilities.formatDate(lastMonth, tz, 'yyyy-MM');

  var sheet = ss.getSheetByName(TAB);
  var count = 0;
  if (sheet && sheet.getLastRow() > 1) {
    var headers = COLUMNS.map(function (c) { return c.header; });
    var monthCol = headers.indexOf('Month') + 1;
    var values = sheet.getRange(2, monthCol, sheet.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < values.length; i++) {
      if (String(values[i][0]) === label) count++;
    }
  }

  // Drive's export endpoint needs the script's own OAuth token.
  var url =
    'https://docs.google.com/spreadsheets/d/' + ss.getId() + '/export?format=xlsx';
  var blob = UrlFetchApp.fetch(url, {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
  })
    .getBlob()
    .setName('DAIT leads ' + label + '.xlsx');

  MailApp.sendEmail({
    to: MONTHLY_REPORT_TO,
    subject: 'DAIT website leads — ' + label + ' (' + count + ')',
    body:
      count +
      ' enquiry/enquiries came through the website in ' +
      label +
      '.\n\nThe attached workbook is the full ledger; filter the Month column ' +
      'to ' +
      label +
      ' to see just that month.\n\nLive sheet: ' +
      ss.getUrl(),
    attachments: [blob],
  });
}
