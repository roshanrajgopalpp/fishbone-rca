/*
 * Data layer – reading the Excel, checking headers, cleaning text,
 * sorting remarks onto bones and grouping repeated / unique issues.
 * Everything runs in the browser.
 */
window.RCA = window.RCA || {};
(function (RCA) {
  "use strict";

  const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const clean = (v) => (v == null ? "" : String(v).replace(/\s+/g, " ").trim());

  // Ticket exports sometimes turn apostrophes into U+FFFD: it���s -> it's
  function fixText(v) {
    return clean(v).replace(/(?<=\w)\ufffd+(?=\w)/g, "'").replace(/\s*\ufffd+\s*/g, " ").trim();
  }
  function cleanId(v) {
    if (v == null) return "";
    return typeof v === "number" ? String(v) : String(v).trim().replace(/\.0$/, "");
  }
  function cleanVersion(v) {
    if (v == null || v === "") return "";
    const s = typeof v === "number" ? String(+v.toFixed(4)) : String(v).trim();
    return s.replace(/^(\d+)\.0$/, "$1");
  }

  /**
   * Reads every sheet and returns the first one that has all required headers.
   * If none has them, returns the closest sheet and the headers it is missing.
   */
  async function readTickets(file, cfg) {
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const required = Object.entries(cfg.required_columns); // [key, header]
    let best = null;

    for (const sheetName of wb.SheetNames) {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: null, raw: true, blankrows: false });
      // the header row may have a title row or two above it
      for (let r = 0; r < Math.min(10, aoa.length); r++) {
        const headers = (aoa[r] || []).map((h) => clean(h));
        const lookup = new Map(headers.map((h, i) => [norm(h), i]).filter(([k]) => k));
        const missing = required.filter(([, h]) => !lookup.has(norm(h))).map(([, h]) => h);
        if (!best || missing.length < best.missing.length) {
          best = { sheetName, headerRow: r, headers: headers.filter(Boolean), missing, lookup, aoa };
        }
        if (!missing.length) break;
      }
      if (best && !best.missing.length) break;
    }

    if (!best) return { ok: false, missing: required.map(([, h]) => h), found: [], sheetName: "" };
    if (best.missing.length) {
      return { ok: false, missing: best.missing, found: best.headers, sheetName: best.sheetName };
    }

    const col = {};
    for (const [key, h] of required) col[key] = best.lookup.get(norm(h));
    for (const [key, names] of Object.entries(cfg.optional_columns)) {
      for (const n of names) {
        if (best.lookup.has(norm(n))) { col[key] = best.lookup.get(norm(n)); break; }
      }
    }

    const rows = [];
    for (let r = best.headerRow + 1; r < best.aoa.length; r++) {
      const row = best.aoa[r] || [];
      const get = (k) => (col[k] === undefined ? null : row[col[k]]);
      const module = clean(get("module"));
      if (!module && !clean(get("id"))) continue; // empty line
      rows.push({
        id: cleanId(get("id")),
        description: fixText(get("description")),
        module,
        remarks: fixText(get("remarks")),
        version: cleanVersion(get("version")),
        account: clean(get("account")),
        status: col.status === undefined ? null : clean(get("status")),
        level: col.service_level === undefined ? null : clean(get("service_level")),
        type: col.ticket_type === undefined ? null : clean(get("ticket_type")),
        team: col.team === undefined ? null : clean(get("team")),
      });
    }
    const optionalFound = Object.keys(cfg.optional_columns).filter((k) => col[k] !== undefined);
    return { ok: true, rows, sheetName: best.sheetName, optionalFound };
  }

  function applyFilters(rows, cfg) {
    const st = (cfg.filters.status || []).map((s) => s.toLowerCase());
    const lv = (cfg.filters.service_level || []).map((s) => s.toLowerCase());
    const kept = rows.filter((r) =>
      r.module &&
      (r.status === null || !st.length || st.includes(r.status.toLowerCase())) &&
      (r.level === null || !lv.length || lv.includes(r.level.toLowerCase())));
    return { kept, withoutModule: rows.filter((r) => !r.module).length };
  }

  // ---------------------------------------------------------------------------
  // Sorting remarks onto bones
  // ---------------------------------------------------------------------------
  function kwRegex(k) {
    k = k.trim().toLowerCase();
    const lead = k.startsWith("*"), trail = k.endsWith("*");
    const core = k.replace(/^\*+|\*+$/g, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp((lead ? "" : "(?<![a-z0-9])") + core + (trail ? "" : "(?![a-z0-9])"));
  }

  function makeClassifier(cfg) {
    const rules = cfg.categories
      .map((c) => ({ name: c.name, pats: (c.keywords || []).filter((k) => k.trim()).map(kwRegex) }))
      .filter((r) => r.pats.length);
    return (text) => {
      const t = String(text).toLowerCase();
      let best = null, score = 0;
      for (const r of rules) {
        const s = r.pats.reduce((a, p) => a + (p.test(t) ? 1 : 0), 0);
        if (s > score) { best = r.name; score = s; }
      }
      return best || cfg.fallback_category;
    };
  }

  // "Settings corrupted" / "Settings file corrupted" / "Corrupted settings" -> same key
  // "ELMS down" / "ELMS server down" / "ELMS was down"                       -> same key
  const STOP = new Set(["a", "an", "the", "is", "was", "were", "has", "have", "had", "been", "got", "get", "of",
    "in", "on", "to", "for", "with", "and", "it", "its", "file", "files", "are", "server"]);
  function remarkKey(text) {
    const words = (String(text).toLowerCase().match(/[a-z0-9]+/g) || [])
      .filter((w) => !STOP.has(w))
      .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w));
    return [...new Set(words)].sort().join(" ") || String(text).toLowerCase();
  }

  const isNA = (v, cfg) => !v || cfg.ignore_remarks.includes(String(v).trim().toLowerCase());

  function mode(list) {
    const c = new Map();
    let best = list[0], n = 0;
    for (const v of list) {
      const k = (c.get(v) || 0) + 1;
      c.set(v, k);
      if (k > n) { best = v; n = k; }
    }
    return best;
  }

  const verLabel = (v) => (!v ? "" : /^v/i.test(v) ? v : "V" + v);

  /** Issue-log rows for one module: same root cause => one row with all ticket IDs. */
  function issueGroups(moduleTickets, cfg) {
    const groups = new Map();
    let naCount = 0;
    for (const t of moduleTickets) {
      // tickets without an RCA are never merged: each gets its own row
      const k = isNA(t.remarks, cfg) ? "__na__" + naCount++ : remarkKey(t.remarks);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(t);
    }
    return [...groups.values()].map((g) => {
      const rcaText = mode(g.map((t) => t.remarks));
      const effects = g.map((t) => t.description).filter(Boolean);
      return {
        n: g.length,
        ids: g.map((t) => t.id).join("\n"),
        build: [...new Set(g.map((t) => verLabel(t.version)).filter(Boolean))].join("\n"),
        rca: isNA(rcaText, cfg) ? "NA" : rcaText,
        effect: effects.length ? mode(effects) : "",
      };
    });
  }

  /** Remarks for one bone: unique (wording variants merged), most frequent first. */
  function boneRemarks(boneTickets, cfg) {
    const groups = new Map();
    for (const t of boneTickets) {
      if (isNA(t.remarks, cfg)) continue;
      const k = remarkKey(t.remarks);
      const g = groups.get(k);
      if (g) g.n++; else groups.set(k, { text: t.remarks, n: 1 });
    }
    return [...groups.values()].sort((a, b) => b.n - a.n).map((g) => g.text);
  }

  function countBy(list, fn) {
    const m = new Map();
    for (const x of list) {
      const k = fn(x);
      if (!k) continue;
      m.set(k, (m.get(k) || 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }

  Object.assign(RCA, { readTickets, applyFilters, makeClassifier, issueGroups, boneRemarks, countBy, remarkKey, isNA, mode, verLabel });
})(window.RCA);
