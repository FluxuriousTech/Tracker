import { useMemo, useRef, useState } from "react";
import api from "../api";
import Icon from "./Icon.jsx";
import {
  IMPORT_FIELDS, autoMatch, readLeadFile, buildLeads, downloadTemplate,
} from "../lib/leadImport.js";

export default function LeadImportModal({ onClose, onDone }) {
  const [stage, setStage] = useState("pick"); // pick | map | importing | done
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState([]);
  const [rows, setRows] = useState([]);
  const [mapping, setMapping] = useState({});
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [result, setResult] = useState(null);
  const [autoAssign, setAutoAssign] = useState(true);
  const inputRef = useRef(null);

  async function handleFile(file) {
    if (!file) return;
    setError("");
    try {
      const { headers, rows } = await readLeadFile(file);
      if (!rows.length) { setError("No data rows found in the file."); return; }
      setFileName(file.name);
      setHeaders(headers);
      setRows(rows);
      setMapping(autoMatch(headers));
      setStage("map");
    } catch (e) {
      setError(e.message || "Could not read that file. Use .csv or .xlsx.");
    }
  }

  const built = useMemo(() => (stage === "map" ? buildLeads(rows, mapping) : []), [stage, rows, mapping]);
  const counts = useMemo(() => {
    const dup = built.filter((b) => b.duplicate).length;
    const err = built.filter((b) => b.issues.length).length;
    const ok = built.length - dup - err;
    return { dup, err, ok, total: built.length };
  }, [built]);

  // which canonical fields are currently mapped (to warn if Company missing)
  const mappedKeys = new Set(Object.values(mapping).filter(Boolean));

  async function doImport() {
    setStage("importing"); setError("");
    // Skip duplicates and rows with issues (missing company etc.)
    const payload = built.filter((b) => !b.duplicate && b.issues.length === 0).map((b) => b.lead);
    try {
      const { data } = await api.post("/leads/bulk", { leads: payload, autoAssign });
      setResult({ ...data, skippedDupPreview: counts.dup, failedPreview: counts.err });
      setStage("done");
      onDone?.();
    } catch (e) {
      setError(e.response?.data?.message || "Import failed.");
      setStage("map");
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <h2>Import leads</h2>
        {error && <div className="alert">{error}</div>}

        {stage === "pick" && (
          <>
            <div
              className={`dropzone ${dragOver ? "over" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files?.[0]); }}
              onClick={() => inputRef.current?.click()}
            >
              <Icon name="plus" size={22} />
              <p><b>Drop your file here</b> or click to browse</p>
              <small>.csv or .xlsx · headers: Company, Contact person, Phone, Email, City, Requirement, Budget, Deadline, Priority, Status, Notes, Source</small>
              <input
                ref={inputRef} type="file" accept=".csv,.xlsx,.xls" hidden
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
            </div>
            <div className="modal-actions">
              <button type="button" className="btn-ghost" onClick={downloadTemplate}>Download template</button>
              <div style={{ flex: 1 }} />
              <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            </div>
          </>
        )}

        {stage === "map" && (
          <>
            <p className="muted" style={{ marginTop: 0 }}>
              <b>{fileName}</b> — match your columns, then review. Duplicates and rows with errors are skipped.
            </p>

            <div className="map-grid">
              {headers.map((h, i) => (
                <div className="map-row" key={i}>
                  <span className="map-src" title={h}>{h || <em>(blank)</em>}</span>
                  <span className="map-arrow">→</span>
                  <select
                    value={mapping[i] || ""}
                    onChange={(e) => setMapping({ ...mapping, [i]: e.target.value })}
                  >
                    <option value="">— ignore —</option>
                    {IMPORT_FIELDS.map((f) => (
                      <option key={f.key} value={f.key}>{f.label}{f.required ? " *" : ""}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            {!mappedKeys.has("company") && (
              <div className="alert">Map a column to <b>Company</b> — it's required.</div>
            )}

            <div className="import-summary">
              <span className="pill ok">{counts.ok} ready</span>
              <span className="pill warn">{counts.dup} duplicate</span>
              <span className="pill err">{counts.err} error</span>
              <span className="muted">of {counts.total} rows</span>
            </div>

            <div className="preview-wrap">
              <table className="preview-table">
                <thead>
                  <tr>
                    <th>#</th><th>Company</th><th>Contact</th><th>Phone</th>
                    <th>City</th><th>Budget</th><th>Deadline</th><th>Priority</th><th>Status</th><th></th>
                  </tr>
                </thead>
                <tbody>
                  {built.slice(0, 200).map((b) => (
                    <tr key={b.rowNum} className={b.duplicate ? "dup" : b.issues.length ? "bad" : ""}>
                      <td>{b.rowNum}</td>
                      <td>{b.lead.company}</td>
                      <td>{b.lead.name}</td>
                      <td>{b.lead.phone}</td>
                      <td>{b.lead.city}</td>
                      <td>{b.lead.budget}</td>
                      <td>{b.lead.deadline}</td>
                      <td>{b.lead.priority}</td>
                      <td>{b.lead.status}</td>
                      <td className="preview-flag">
                        {b.duplicate ? "duplicate" : b.issues.length ? b.issues.join("; ") : "✓"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {built.length > 200 && <p className="muted">Showing first 200 of {built.length} rows.</p>}
            </div>

            <label className="checkline" style={{ marginTop: 10 }}>
              <input type="checkbox" checked={autoAssign} onChange={(e) => setAutoAssign(e.target.checked)} />
              Auto-assign these leads randomly across the Sales team
            </label>

            <div className="modal-actions">
              <button type="button" className="btn-ghost" onClick={() => setStage("pick")}>← Back</button>
              <div style={{ flex: 1 }} />
              <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
              <button
                type="button" className="btn-primary"
                disabled={counts.ok === 0 || !mappedKeys.has("company")}
                onClick={doImport}
              >
                Import {counts.ok} lead{counts.ok === 1 ? "" : "s"}
              </button>
            </div>
          </>
        )}

        {stage === "importing" && <p style={{ padding: "24px 0" }}>Importing… please wait.</p>}

        {stage === "done" && result && (
          <>
            <div className="import-result">
              <div className="ir-big ok">{result.added}</div>
              <p>leads added</p>
            </div>
            <ul className="ir-list">
              <li><b>{result.added}</b> added</li>
              <li><b>{result.skipped}</b> skipped (duplicates)</li>
              <li><b>{result.failed}</b> failed (errors)</li>
            </ul>
            {result.autoAssigned
              ? <p className="muted" style={{ textAlign: "center" }}>Distributed randomly across {result.salesCount} sales {result.salesCount === 1 ? "person" : "people"}.</p>
              : autoAssign && result.added > 0
                ? <p className="muted" style={{ textAlign: "center" }}>No Sales-team members found, so leads are left unassigned for now.</p>
                : null}
            <div className="modal-actions">
              <div style={{ flex: 1 }} />
              <button type="button" className="btn-primary" onClick={onClose}>Done</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
