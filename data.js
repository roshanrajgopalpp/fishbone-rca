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

  function toDate(v) {
    if (v instanceof Date) return isNaN(v) ? null : v;
    if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000)); // Excel serial
    if (typeof v === "string" && v.trim()) { const d = new Date(v); return isNaN(d) ? null : d; }
    return null;
  }

  /**
   * Reads every sheet and uses the first one that has all required headers.
   * If none has them, returns the closest sheet and the headers it is missing.
   */
  async function readTickets(file, cfg) {
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
    const cols = Object.entries(cfg.columns); // [key, {header, aliases, required}]
    const required = cols.filter(([, c]) => c.required);
    const names = (c) => [c.header, ...(c.aliases || [])].map(norm);
    let best = null;

    for (const sheetName of wb.SheetNames) {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: null, raw: true, blankrows: false });
      for (let r = 0; r < Math.min(10, aoa.length); r++) { // header row may sit below a title row
        const headers = (aoa[r] || []).map((h) => clean(h));
        const lookup = new Map();
        headers.forEach((h, i) => { const k = norm(h); if (k && !lookup.has(k)) lookup.set(k, i); });
        const find = (c) => { for (const n of names(c)) if (lookup.has(n)) return lookup.get(n); return undefined; };
        const missing = required.filter(([, c]) => find(c) === undefined).map(([, c]) => c.header);
        if (!best || missing.length < best.missing.length) {
          best = { sheetName, headerRow: r, headers: headers.filter(Boolean), missing, find, aoa };
        }
        if (!missing.length) break;
      }
      if (best && !best.missing.length) break;
    }

    if (!best) return { ok: false, missing: required.map(([, c]) => c.header), found: [], sheetName: "" };
    if (best.missing.length) return { ok: false, missing: best.missing, found: best.headers, sheetName: best.sheetName };

    const col = {};
    for (const [key, c] of cols) col[key] = best.find(c);
    const has = {};
    for (const key of ["status", "engg", "type", "team", "created"]) has[key] = col[key] !== undefined;
    const yes = new Set(cfg.engg_yes_values.map((v) => v.toLowerCase()));
    const rows = [];
    let excluded = 0;
    for (let r = best.headerRow + 1; r < best.aoa.length; r++) {
      const row = best.aoa[r] || [];
      const get = (k) => (col[k] === undefined ? null : row[col[k]]);
      const id = cleanId(get("id"));
      const module = clean(get("module"));
      if (!id && !module) continue; // empty line
      const remarks = fixText(get("remarks"));
      if (isExcludedRca(remarks, cfg)) { excluded++; continue; } // RCA = N/A -> not part of the output
      rows.push({
        id,
        description: fixText(get("description")),
        module: module || "Not specified",
        remarks,
        effect: fixText(get("effect")) || cfg.effect_not_given,
        version: cleanVersion(get("version")),
        account: clean(get("account")),
        status: clean(get("status")),
        engg: yes.has(clean(get("engg")).toLowerCase()),
        type: clean(get("type")),
        team: clean(get("team")),
        created: has.created ? toDate(get("created")) : null,
      });
    }
    return { ok: true, rows, excluded, has, sheetName: best.sheetName };
  }

  /** RCA Remarks is N/A (or empty): the ticket is left out of everything. */
  function isExcludedRca(remarks, cfg) {
    const v = String(remarks || "").trim().toLowerCase();
    return !v || cfg.excluded_rca_values.some((x) => x.toLowerCase() === v);
  }

  /**
   * Groups tickets by Issue Effect. Wording variants are merged
   * ("Unable to login" / "Unable to log in" / "Not able to login" share a key),
   * the most common wording is shown. Largest group first.
   */
  function effectGroups(list) {
    const m = new Map();
    for (const t of list) {
      const k = remarkKey(t.effect);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(t);
    }
    return [...m.values()].map((g) => ({ text: mode(g.map((t) => t.effect)), n: g.length, tickets: g }))
      .sort((a, b) => b.n - a.n);
  }

  /**
   * Every figure shown on the dashboard and on the overview slides.
   * One function, so the page and the PPT always agree.
   */
  function computeStats(all, cfg, has) {
    const closedSet = new Set(cfg.closed_status_values.map((v) => v.toLowerCase()));
    const closed = all.filter((t) => closedSet.has(t.status.toLowerCase())).length;
    const enggTickets = all.filter((t) => t.engg);

    const pct = (n) => (all.length ? n / all.length : 0);

    const dates = all.map((t) => t.created).filter(Boolean).sort((a, b) => a - b);
    const fmt = (d) => d.toLocaleString("en-GB", { month: "short", year: "numeric" });
    const period = !dates.length ? "" : fmt(dates[0]) === fmt(dates[dates.length - 1]) ? fmt(dates[0])
      : `${fmt(dates[0])} to ${fmt(dates[dates.length - 1])}`;

    return {
      total: all.length, closed, engg: enggTickets.length, pct, period, has,
      effects: effectGroups(all),
      modules: countBy(all, (t) => t.module),
      customers: countBy(all, (t) => t.account),
      types: countBy(all, (t) => t.type),
      versions: countBy(all, (t) => t.version),
      enggByModule: countBy(enggTickets, (t) => t.module),
      enggByTeam: countBy(enggTickets, (t) => t.team),
    };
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
    const t = String(text).toLowerCase()
      .replace(/\b(log|sign)\s*-?\s*(on|in)\b/g, "login")   // log on / logon / log in / sign-in -> login
      .replace(/\bnot able to\b|\bcannot\b|\bcan't\b|\bcan not\b/g, "unable to");
    const words = (t.match(/[a-z0-9]+/g) || [])
      .filter((w) => !STOP.has(w))
      .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w));
    return [...new Set(words)].sort().join(" ") || String(text).toLowerCase();
  }

  const isNA = (v, cfg) => isExcludedRca(v, cfg);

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
      const effects = g.map((t) => t.effect).filter(Boolean);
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

  Object.assign(RCA, { readTickets, isExcludedRca, effectGroups, computeStats, makeClassifier, issueGroups, boneRemarks, countBy, remarkKey, isNA, mode, verLabel });
})(window.RCA);
