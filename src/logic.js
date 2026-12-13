"use strict";
// Helpdesk Export Mapper core logic: pure functions, no DOM, no fetch.

const SOURCE_ROW = Symbol("source row");

function parseCSVText(text) {
  const rows = []; let row = [], field = "", inQ = false;
  const s = String(text || "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQ) { if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else inQ = false; } else field += c; }
    else if (c === '"') inQ = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(field); field = ""; if (row.length > 1 || row[0] !== "") rows.push(row); row = []; }
    else field += c;
  }
  row.push(field); if (row.length > 1 || row[0] !== "") rows.push(row);
  if (!rows.length) return [];
  const headers = rows[0].map((h) => String(h).trim());
  return rows.slice(1).filter((r) => r.some((v) => String(v).trim() !== "")).map((r, idx) => {
    const obj = { [SOURCE_ROW]: idx + 2 };
    headers.forEach((h, j) => { obj[h] = r[j] != null ? String(r[j]).trim() : ""; });
    return obj;
  });
}

function toCSV(rows, cols) {
  const esc = (v) => { const t = String(v == null ? "" : v); return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const useCols = cols && cols.length ? cols : (rows.length ? Object.keys(rows[0]).filter((k) => k !== "_row") : []);
  return [useCols.join(",")].concat(rows.map((r) => useCols.map((c) => esc(r[c])).join(","))).join("\n") + "\n";
}

const STATUS_ZD_TO_FD = { new: "Open", open: "Open", pending: "Pending", hold: "Pending", solved: "Resolved", closed: "Closed", deleted: "Closed" };
const STATUS_ZD_TO_INTERCOM = { new: "Open", open: "Open", pending: "Open", hold: "Open", solved: "Closed", closed: "Closed", deleted: "Closed" };
const STATUS_FD_TO_ZD = { open: "open", pending: "pending", resolved: "solved", closed: "closed" };
const PRIORITY_MAP = { low: "Low", normal: "Medium", high: "High", urgent: "Urgent" };
const PRIORITY_FD_NUMERIC = { low: "1", normal: "2", high: "3", urgent: "4" };

const PRESET_MAPS = {
  "zendesk-to-freshdesk": { label: "Zendesk to Freshdesk", columns: { "Ticket ID": "Ticket ID", Subject: "Subject", Description: "Description", Status: "Status", Priority: "Priority", "Requester Email": "Requester Email", "Requester Name": "Requester Name", "Assignee Email": "Agent Email", Tags: "Tags", "Created At": "Created At", "Updated At": "Updated At" }, statusMap: STATUS_ZD_TO_FD, priorityMap: PRIORITY_MAP, dateFormat: "YYYY-MM-DD", required: ["Subject", "Requester Email"] },
  "zendesk-to-intercom": { label: "Zendesk to Intercom", columns: { Subject: "Title", Description: "Body", Status: "State", "Requester Email": "Contact Email", "Requester Name": "Contact Name", Tags: "Tags", "Created At": "Created At" }, statusMap: STATUS_ZD_TO_INTERCOM, priorityMap: null, dateFormat: "ISO", required: ["Title", "Contact Email"] },
  "freshdesk-to-zendesk": { label: "Freshdesk to Zendesk", columns: { Subject: "Subject", Description: "Description", Status: "Status", Priority: "Priority", "Requester Email": "Requester Email", Tags: "Tags", "Created At": "Created At" }, statusMap: null, priorityMap: null, dateFormat: "YYYY-MM-DD", required: ["Subject", "Requester Email"] }
};

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

function parseDateFlexible(value) {
  if (value == null || String(value).trim() === "") return null;
  const s = String(value).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)));
  m = s.match(/^(\d{1,2})[\/](\d{1,2})[\/](\d{4})/);
  if (m) {
    // Ambiguity rule: first part over 12 means DD/MM, second over 12 means MM/DD, else assume MM/DD (US helpdesk exports)
    let a = +m[1], b = +m[2];
    let day, mon;
    if (a > 12) { day = a; mon = b; } else { mon = a; day = b; }
    return new Date(Date.UTC(+m[3], mon - 1, day));
  }
  m = s.match(/^(\d{1,2})[\/](\d{1,2})[\/](\d{2})$/);
  if (m) return new Date(Date.UTC(2000 + (+m[3]), +m[1] - 1, +m[2]));
  m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/);
  if (m) { const mon = MONTHS[m[1].slice(0, 3).toLowerCase()]; if (mon != null) return new Date(Date.UTC(+m[3], mon, +m[2])); }
  m = s.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})/);
  if (m) { const mon = MONTHS[m[2].slice(0, 3).toLowerCase()]; if (mon != null) return new Date(Date.UTC(+m[3], mon, +m[1])); }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function formatDate(date, format) {
  if (!date || isNaN(date.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  const Y = date.getUTCFullYear(), M = p(date.getUTCMonth() + 1), D = p(date.getUTCDate());
  if (format === "MM/DD/YYYY") return M + "/" + D + "/" + Y;
  if (format === "DD/MM/YYYY") return D + "/" + M + "/" + Y;
  if (format === "ISO") return date.toISOString();
  return Y + "-" + M + "-" + D;
}

function splitTags(value, seps) {
  if (value == null) return [];
  const pattern = new RegExp("[" + (seps || ",;|") + "]");
  return String(value).split(pattern).map((t) => t.trim()).filter(Boolean);
}

function joinTags(tags, sep) { return (tags || []).join(sep || ";"); }
function transformTags(value, toSep) { return joinTags(splitTags(value), toSep || ";"); }

function isValidEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim()); }

function looksLikeDateCol(name) { return /date|created|updated|closed|solved/i.test(name || ""); }
function looksLikeEmailCol(name) { return /email/i.test(name || ""); }

function mapRow(row, presetKeyOrPreset, opts) {
  const preset = typeof presetKeyOrPreset === "string" ? PRESET_MAPS[presetKeyOrPreset] : presetKeyOrPreset;
  if (!preset) throw new Error("Unknown preset: " + presetKeyOrPreset);
  const o = opts || {};
  const out = {};
  const cols = o.columns || preset.columns;
  for (const src of Object.keys(cols)) {
    const dest = cols[src];
    let val = row[src] != null ? String(row[src]) : "";
    const destLower = dest.toLowerCase(), srcLower = src.toLowerCase();
    if (destLower === "status" || srcLower === "status") {
      const key = val.trim().toLowerCase();
      if (presetKeyOrPreset === "freshdesk-to-zendesk" || (preset.label || "").startsWith("Freshdesk")) {
        out[dest] = STATUS_FD_TO_ZD[key] || val; continue;
      }
      if (preset.statusMap && preset.statusMap[key]) val = preset.statusMap[key];
    } else if ((destLower === "priority" || srcLower === "priority") && preset.priorityMap) {
      const key = val.trim().toLowerCase();
      if (preset.priorityMap[key]) val = preset.priorityMap[key];
    } else if (looksLikeDateCol(dest) || looksLikeDateCol(src)) {
      const d = parseDateFlexible(val);
      if (d) val = formatDate(d, o.dateFormat || preset.dateFormat || "YYYY-MM-DD");
    } else if (destLower === "tags" || srcLower === "tags") {
      val = transformTags(val, o.tagSeparator || ";");
    }
    out[dest] = val;
  }
  return out;
}

function sourceRowNumber(row) {
  // Objects built by callers can still supply numeric _row metadata.
  return row[SOURCE_ROW] ?? (Number.isSafeInteger(row._row) && row._row >= 2 ? row._row : undefined);
}

function mapRows(rows, presetKey, opts) {
  const preset = typeof presetKey === "string" ? PRESET_MAPS[presetKey] : presetKey;
  return (rows || []).map((r) => {
    const mapped = mapRow(r, preset, opts);
    mapped[SOURCE_ROW] = sourceRowNumber(r);
    return mapped;
  });
}

function validateRows(rows, presetKeyOrPreset) {
  const preset = typeof presetKeyOrPreset === "string" ? PRESET_MAPS[presetKeyOrPreset] : presetKeyOrPreset;
  const required = (preset && preset.required) || [];
  const errors = [];
  (rows || []).forEach((r, i) => {
    const rowNum = sourceRowNumber(r) ?? i + 2;
    required.forEach((f) => { if (!String(r[f] || "").trim()) errors.push({ row: rowNum, field: f, message: "Missing required field: " + f }); });
    Object.keys(r).forEach((k) => {
      if (k === "_row") return;
      const v = String(r[k] || "");
      if (!v) return;
      if (looksLikeEmailCol(k) && !isValidEmail(v)) errors.push({ row: rowNum, field: k, message: "Bad email: " + v });
      if (looksLikeDateCol(k) && !parseDateFlexible(v)) errors.push({ row: rowNum, field: k, message: "Bad date: " + v });
    });
  });
  return errors;
}

function exportMappingJSON(presetKeyOrPreset, opts) {
  const preset = typeof presetKeyOrPreset === "string" ? PRESET_MAPS[presetKeyOrPreset] : presetKeyOrPreset;
  return JSON.stringify({ version: 1, preset: typeof presetKeyOrPreset === "string" ? presetKeyOrPreset : (preset.label || "custom"), columns: (opts && opts.columns) || preset.columns, dateFormat: (opts && opts.dateFormat) || preset.dateFormat || "YYYY-MM-DD", tagSeparator: (opts && opts.tagSeparator) || ";" }, null, 2);
}

function parseMappingJSON(text) {
  const obj = JSON.parse(text);
  if (!obj || typeof obj !== "object" || !obj.columns) throw new Error("Mapping JSON needs a columns object");
  return obj;
}

const api = { parseCSVText, toCSV, PRESET_MAPS, STATUS_ZD_TO_FD, STATUS_ZD_TO_INTERCOM, STATUS_FD_TO_ZD, PRIORITY_MAP, parseDateFlexible, formatDate, splitTags, joinTags, transformTags, isValidEmail, mapRow, mapRows, validateRows, exportMappingJSON, parseMappingJSON };
if (typeof module !== "undefined" && module.exports) { module.exports = api; }
if (typeof window !== "undefined") { window.HelpdeskExportMapper = api; }
