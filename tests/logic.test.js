"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../src/logic.js");

test("preset maps exist for the three routes", () => {
  assert.ok(L.PRESET_MAPS["zendesk-to-freshdesk"]);
  assert.ok(L.PRESET_MAPS["zendesk-to-intercom"]);
  assert.ok(L.PRESET_MAPS["freshdesk-to-zendesk"]);
});

test("zendesk to freshdesk maps columns and status values", () => {
  const row = { "Ticket ID": "42", Subject: "Cannot log in", Description: "Help", Status: "solved", Priority: "normal", "Requester Email": "user@example.com", "Requester Name": "Ana Example", "Assignee Email": "agent@example.com", Tags: "login, urgent", "Created At": "2026-01-05", "Updated At": "2026-01-06" };
  const out = L.mapRow(row, "zendesk-to-freshdesk");
  assert.equal(out.Status, "Resolved");
  assert.equal(out.Priority, "Medium");
  assert.equal(out.Subject, "Cannot log in");
});

test("zendesk to intercom renames fields and state", () => {
  const out = L.mapRow({ Subject: "Billing", Description: "Refund please", Status: "closed", "Requester Email": "user@example.com", "Requester Name": "Ana", Tags: "billing", "Created At": "2026-01-05" }, "zendesk-to-intercom");
  assert.equal(out.Title, "Billing");
  assert.equal(out.State, "Closed");
  assert.equal(out["Contact Email"], "user@example.com");
});

test("multi-format date parsing", () => {
  const a = L.parseDateFlexible("2026-01-05");
  assert.equal(L.formatDate(a, "YYYY-MM-DD"), "2026-01-05");
  const b = L.parseDateFlexible("13/02/2026"); // first part over 12 means DD/MM
  assert.equal(L.formatDate(b, "YYYY-MM-DD"), "2026-02-13");
  const c = L.parseDateFlexible("Jan 5, 2026");
  assert.equal(L.formatDate(c, "YYYY-MM-DD"), "2026-01-05");
  const d = L.parseDateFlexible("2026-01-05T10:30:00Z");
  assert.equal(L.formatDate(d, "MM/DD/YYYY"), "01/05/2026");
  assert.equal(L.parseDateFlexible("not a date"), null);
});

test("date reformatting in a mapped row", () => {
  const out = L.mapRow({ Subject: "X", "Requester Email": "u@example.com", "Created At": "01/05/2026" }, "zendesk-to-freshdesk");
  assert.equal(out["Created At"], "2026-01-05");
});

test("tag split and join transforms", () => {
  assert.deepEqual(L.splitTags("a, b; c|d"), ["a", "b", "c", "d"]);
  assert.equal(L.joinTags(["a", "b"], ";"), "a;b");
  assert.equal(L.transformTags("login, urgent", ";"), "login;urgent");
  const out = L.mapRow({ Subject: "X", "Requester Email": "u@example.com", Tags: "one,two" }, "zendesk-to-freshdesk");
  assert.equal(out.Tags, "one;two");
});

test("row validation catches missing required, bad email and bad date", () => {
  const rows = L.mapRows([{ Subject: "", "Requester Email": "not-an-email", "Created At": "garbage" }], "zendesk-to-freshdesk");
  const errs = L.validateRows(rows, "zendesk-to-freshdesk");
  assert.ok(errs.some((e) => /Missing required/.test(e.message)));
  assert.ok(errs.some((e) => /Bad email/.test(e.message)));
  assert.ok(errs.some((e) => /Bad date/.test(e.message)));
});

test("freshdesk to zendesk status values go back", () => {
  const out = L.mapRow({ Subject: "X", Description: "", Status: "Resolved", Priority: "High", "Requester Email": "u@example.com", Tags: "", "Created At": "2026-01-05" }, "freshdesk-to-zendesk");
  assert.equal(out.Status, "solved");
});

test("mapping JSON export round trips", () => {
  const json = L.exportMappingJSON("zendesk-to-freshdesk");
  const parsed = L.parseMappingJSON(json);
  assert.equal(parsed.preset, "zendesk-to-freshdesk");
  assert.equal(parsed.columns.Subject, "Subject");
  assert.throws(() => L.parseMappingJSON("{}"), /columns/);
});

test("CSV parse and serialise round trip", () => {
  const rows = L.parseCSVText('Subject,Status\n"Hello, world",open');
  assert.equal(rows[0].Subject, "Hello, world");
  const csv = L.toCSV([{ Subject: "A,B", Status: "Open" }], ["Subject", "Status"]);
  assert.match(csv, /"A,B"/);
});

test("validation findings preserve row, field and message when written to CSV", () => {
  const badDate = 'not a "date",\nplease check';
  const errors = L.validateRows([
    { _row: 3, Subject: "", "Requester Email": "operator@example.test", "Created At": badDate },
    { _row: 5, Subject: "Example", "Requester Email": "bad\remail" },
  ], "zendesk-to-freshdesk");

  assert.equal(L.toCSV(errors, ["row", "field", "message"]),
    'row,field,message\n' +
    '3,Subject,Missing required field: Subject\n' +
    '3,Created At,"Bad date: not a ""date"",\nplease check"\n' +
    '5,Requester Email,"Bad email: bad\remail"\n');
});

test("validation report uses generated row numbers even when the CSV has a _row field", () => {
  const source = L.parseCSVText(
    'Subject,Requester Email,_row\n,first@example.test,99\n,second@example.test,=1+1');
  const preset = "zendesk-to-freshdesk";
  const mapped = L.mapRows(source, preset);
  const findings = L.validateRows(mapped, preset);
  assert.equal(L.toCSV(findings, ["row", "field", "message"]),
    "row,field,message\n" +
    "2,Subject,Missing required field: Subject\n" +
    "3,Subject,Missing required field: Subject\n");
  assert.deepEqual(source.map((row) => row._row), ["99", "=1+1"]);
  const references = L.mapRows(source, preset, { columns: { _row: "Source Reference" } });
  assert.deepEqual(references.map((row) => row["Source Reference"]), ["99", "=1+1"]);
  assert.equal(L.validateRows(L.mapRows(source.slice(1), preset), preset)[0].row, 3);
});
