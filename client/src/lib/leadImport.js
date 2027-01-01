// xlsx is heavy, so it's imported on demand inside readLeadFile().

// Canonical lead fields we import, with the header names we auto-match.
export const IMPORT_FIELDS = [
  { key: "company", label: "Company", required: true, aliases: ["company", "companyname", "business", "organisation", "organization"] },
  { key: "name", label: "Contact person", aliases: ["contactperson", "contact", "name", "contactname", "person"] },
  { key: "phone", label: "Phone", aliases: ["phone", "mobile", "number", "contactnumber", "phoneno", "mobileno"] },
  { key: "email", label: "Email", aliases: ["email", "mail", "emailid", "emailaddress"] },
  { key: "city", label: "City", aliases: ["city", "location", "town"] },
  { key: "requirement", label: "Requirement", aliases: ["requirement", "requirements", "need", "need", "project", "projectdetails", "details"] },
  { key: "budget", label: "Budget", aliases: ["budget", "amount", "value"] },
  { key: "deadline", label: "Deadline", aliases: ["deadline", "due", "duedate", "date"] },
  { key: "priority", label: "Priority", aliases: ["priority"] },
  { key: "status", label: "Status", aliases: ["status", "stage"] },
  { key: "notes", label: "Notes", aliases: ["notes", "note", "remark", "remarks", "comment", "comments"] },
  { key: "source", label: "Source", aliases: ["source", "link", "url", "via", "channel"] },
];

const normHeader = (s) => String(s || "").toLowerCase().replace(/[\s_\-./]+/g, "").trim();

// Guess which canonical field each file header maps to.
export function autoMatch(headers) {
  const mapping = {}; // fileHeaderIndex -> fieldKey | ""
  headers.forEach((h, i) => {
    const n = normHeader(h);
    let found = "";
    for (const f of IMPORT_FIELDS) {
      if (normHeader(f.label) === n || f.key === n || f.aliases.includes(n)) { found = f.key; break; }
    }
    mapping[i] = found;
  });
  return mapping;
}

// ---- robust CSV parser (handles quotes, commas-in-quotes, CRLF, BOM) -------
export function parseCSV(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // strip BOM
  const rows = [];
  let row = [], field = "", i = 0, inQuotes = false;
  const pushField = () => { row.push(field); field = ""; };
  const pushRow = () => { rows.push(row); row = []; };
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"') { inQuotes = true; i++; continue; }
    if (c === ",") { pushField(); i++; continue; }
    if (c === "\r") { i++; continue; }
    if (c === "\n") { pushField(); pushRow(); i++; continue; }
    field += c; i++;
  }
  // last field/row if file doesn't end with newline
  if (field.length > 0 || row.length > 0) { pushField(); pushRow(); }
  // drop fully-empty trailing rows
  return rows.filter((r) => r.some((v) => String(v).trim() !== ""));
}

// Read a File (.csv or .xlsx) -> { headers: [...], rows: [[...], ...] } as strings.
export function readLeadFile(file) {
  return new Promise((resolve, reject) => {
    const name = (file.name || "").toLowerCase();
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the file"));

    if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
      reader.onload = async (e) => {
        try {
          const XLSX = await import("xlsx"); // loaded only when importing a spreadsheet
          const wb = XLSX.read(new Uint8Array(e.target.result), { type: "array" });
          const sheet = wb.Sheets[wb.SheetNames[0]];
          const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "" });
          const clean = aoa.filter((r) => r.some((v) => String(v).trim() !== ""));
          if (!clean.length) return reject(new Error("The sheet is empty"));
          resolve({ headers: clean[0].map((h) => String(h)), rows: clean.slice(1).map((r) => r.map((v) => String(v))) });
        } catch (err) { reject(err); }
      };
      reader.readAsArrayBuffer(file);
    } else {
      reader.onload = (e) => {
        try {
          const aoa = parseCSV(String(e.target.result));
          if (!aoa.length) return reject(new Error("The file is empty"));
          resolve({ headers: aoa[0].map((h) => String(h)), rows: aoa.slice(1) });
        } catch (err) { reject(err); }
      };
      reader.readAsText(file, "utf-8");
    }
  });
}

// DD-MM-YYYY (or DD/MM/YYYY) -> ISO yyyy-mm-dd. Never MM-DD. Blank -> "".
export function parseDeadline(v) {
  const s = String(v || "").trim();
  if (!s) return { value: "", ok: true };
  const m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    let [, d, mo, y] = m;
    d = +d; mo = +mo; y = +y;
    if (y < 100) y += 2000;
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
      const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const dt = new Date(iso);
      if (!isNaN(dt.getTime())) return { value: iso, ok: true };
    }
  }
  // already ISO?
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) { const dt = new Date(s); if (!isNaN(dt.getTime())) return { value: s, ok: true }; }
  return { value: "", ok: false };
}

// dedupe key: same company AND phone, ignoring spaces/dashes/case
export function dedupeKey(company, phone) {
  const norm = (x) => String(x || "").toLowerCase().replace(/[\s\-()+.]/g, "").trim();
  return norm(company) + "|" + norm(phone);
}

// Turn parsed rows + column mapping into clean lead objects + per-row issues.
export function buildLeads(rows, mapping) {
  const colFor = {}; // fieldKey -> column index
  Object.entries(mapping).forEach(([idx, key]) => { if (key) colFor[key] = +idx; });

  const seen = new Set();
  return rows.map((r, i) => {
    const get = (k) => (colFor[k] != null ? String(r[colFor[k]] ?? "").trim() : "");
    const lead = {
      company: get("company"), name: get("name"), phone: get("phone"),
      email: get("email"), city: get("city"), requirement: get("requirement"),
      budget: get("budget"), priority: get("priority"), status: get("status"),
      notes: get("notes"), source: get("source"),
    };
    const dl = parseDeadline(get("deadline"));
    lead.deadline = dl.value;

    const issues = [];
    if (!lead.company) issues.push("Missing Company");
    if (get("deadline") && !dl.ok) issues.push("Bad deadline (use DD-MM-YYYY)");

    const key = dedupeKey(lead.company, lead.phone);
    let duplicate = false;
    if (lead.company) {
      if (seen.has(key)) duplicate = true;
      seen.add(key);
    }
    return { rowNum: i + 1, lead, issues, duplicate };
  });
}

// Download a ready-to-fill CSV template with the exact headers.
export function downloadTemplate() {
  const headers = ["Company", "Contact person", "Phone", "Email", "City", "Requirement", "Budget", "Deadline", "Priority", "Status", "Notes", "Source"];
  const sample = ["Acme Retail Pvt Ltd", "Priya Sharma", "09876543210", "priya@acme.in", "Mumbai", "E-commerce website", "₹3.15 lakh", "15-02-2027", "Call first", "New", "Met at expo", "https://acme.in"];
  const esc = (v) => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  const csv = "\uFEFF" + headers.join(",") + "\n" + sample.map(esc).join(",") + "\n";
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "leads-template.csv";
  document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
}
