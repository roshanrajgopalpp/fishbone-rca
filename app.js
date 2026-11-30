/*
 * Fishbone RCA – everything runs in the browser.
 *   1. Read the Excel/CSV with SheetJS
 *   2. Sort every RCA remark onto a bone using the keywords in config.js
 *   3. Show a live preview per module
 *   4. Build the PowerPoint with PptxGenJS and download it
 * No data is sent to any server.
 */
(() => {
  "use strict";

  const BASE = window.FISHBONE_CONFIG;
  const IMG = window.FISHBONE_IMAGE;
  const KW_STORE = "fishbone-rca-keywords";
  const SLIDE_W = 13.333, SLIDE_H = 7.5;
  const [REF_W, REF_H] = BASE.reference_image_size;
  const SX = SLIDE_W / REF_W, SY = SLIDE_H / REF_H;
  const PT_TO_CQW = 100 / 72 / SLIDE_W;     // font size on the preview scales with its width
  const MAX_TABLE_ROWS = 400;

  let cfg = buildConfig();
  let tickets = [];          // {idx, id, module, remarks, version, auto, bone, source}
  let modules = [];          // module names in the order they first appear
  let selected = null;
  let fileLabel = "";
  const overrides = new Map(); // ticket idx -> bone chosen by hand

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const color = (name) => "#" + ((cfg.categories.find((c) => c.name === name) || {}).color || "595959");

  document.documentElement.style.setProperty("--fish", `url("${IMG}")`);

  // ---------------------------------------------------------------------------
  // Config (keywords can be overridden per browser)
  // ---------------------------------------------------------------------------
  function buildConfig() {
    const c = JSON.parse(JSON.stringify(BASE));
    try {
      const saved = JSON.parse(localStorage.getItem(KW_STORE) || "null");
      if (saved) c.categories.forEach((cat) => { if (Array.isArray(saved[cat.name])) cat.keywords = saved[cat.name]; });
    } catch (e) { /* storage unavailable: use defaults */ }
    return c;
  }

  // ---------------------------------------------------------------------------
  // Reading spreadsheets
  // ---------------------------------------------------------------------------
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  const clean = (v) => (v == null ? "" : String(v).replace(/\s+/g, " ").trim());

  function cleanVersion(v) {
    if (v == null || v === "") return "";
    const s = typeof v === "number" ? String(+v.toFixed(4)) : String(v).trim();
    return s.replace(/^(\d+)\.0$/, "$1");
  }

  function detectColumns(headers) {
    const lookup = new Map(headers.map((h) => [norm(h), h]));
    const found = {};
    for (const [key, names] of Object.entries(cfg.column_aliases)) {
      for (const n of names) {
        if (lookup.has(norm(n))) { found[key] = headers.indexOf(lookup.get(norm(n))); break; }
      }
    }
    return found;
  }

  async function readFiles(files) {
    const rows = [];
    const skipped = [];
    for (const f of files) {
      const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
      for (const sheetName of wb.SheetNames) {
        const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: null, raw: true, blankrows: false });
        if (!aoa.length) continue;
        // header = first row that has both a module and a remarks column (allows title rows above)
        let headerRow = -1, cols = null;
        for (let r = 0; r < Math.min(10, aoa.length); r++) {
          const c = detectColumns((aoa[r] || []).map((h) => String(h ?? "").trim()));
          if (c.module !== undefined && c.remarks !== undefined) { headerRow = r; cols = c; break; }
        }
        if (headerRow < 0) { skipped.push(`${f.name} / ${sheetName}`); continue; }
        for (let r = headerRow + 1; r < aoa.length; r++) {
          const row = aoa[r] || [];
          const get = (k) => (cols[k] === undefined ? null : row[cols[k]]);
          rows.push({
            module: clean(get("module")),
            remarks: clean(get("remarks")),
            version: cleanVersion(get("version")),
            status: cols.status === undefined ? null : clean(get("status")),
            level: cols.service_level === undefined ? null : clean(get("service_level")),
            given: clean(get("category")),
            id: clean(get("ticket_id")),
            source: files.length > 1 ? `${f.name} / ${sheetName}` : sheetName,
          });
        }
      }
    }
    return { rows, skipped };
  }

  function applyFilters(rows) {
    const st = (cfg.filters.status || []).map((s) => s.toLowerCase());
    const lv = (cfg.filters.service_level || []).map((s) => s.toLowerCase());
    return rows.filter((r) =>
      r.module &&
      (r.status === null || !st.length || st.includes(r.status.toLowerCase())) &&
      (r.level === null || !lv.length || lv.includes(r.level.toLowerCase())));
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

  function compileRules() {
    return cfg.categories
      .map((c) => ({ name: c.name, pats: (c.keywords || []).filter((k) => k.trim()).map(kwRegex) }))
      .filter((r) => r.pats.length);
  }

  function classify(text, given, rules) {
    if (given) {
      const hit = cfg.categories.find((c) => c.name.toLowerCase() === given.toLowerCase());
      if (hit) return hit.name;
    }
    const t = text.toLowerCase();
    let best = null, score = 0;
    for (const r of rules) {
      const s = r.pats.reduce((a, p) => a + (p.test(t) ? 1 : 0), 0);
      if (s > score) { best = r.name; score = s; }
    }
    return best || cfg.fallback_category;
  }

  function sortAll() {
    const rules = compileRules();
    for (const t of tickets) {
      t.auto = classify(t.remarks, t.given, rules);
      t.bone = overrides.get(t.idx) || t.auto;
    }
  }

  // "Settings corrupted" / "Settings file corrupted" / "Corrupted settings" -> same key
  const STOP = new Set(["a", "an", "the", "is", "was", "were", "has", "have", "had", "been", "got", "get",
    "of", "in", "on", "to", "for", "with", "and", "it", "its", "file", "files", "are"]);
  function remarkKey(text) {
    const words = (text.toLowerCase().match(/[a-z0-9]+/g) || [])
      .filter((w) => !STOP.has(w))
      .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w));
    return [...new Set(words)].sort().join(" ") || text.toLowerCase();
  }

  // ---------------------------------------------------------------------------
  // Layout of one module slide (shared by the preview and the PPT)
  // ---------------------------------------------------------------------------
  function fitText(lines, w, h) {
    for (const size of [11, 10, 9]) {
      const perLine = Math.max(8, Math.floor((w * 72) / (size * 0.52)));
      const n = lines.reduce((a, l) => a + Math.ceil(Math.max(1, l.length) / perLine), 0);
      if (n * size * 1.22 / 72 + lines.length * 3 / 72 + 0.1 <= h) return { size, lines };
    }
    const limit = Math.floor((w * 72) / (9 * 0.52)) * 3;
    return { size: 9, lines: lines.map((l) => (l.length > limit ? l.slice(0, limit - 1).trimEnd() + "…" : l)) };
  }

  function moduleLayout(name) {
    const mt = tickets.filter((t) => t.module === name);
    const skip = new Set(cfg.ignore_remarks.map((s) => s.toLowerCase()));
    const notes = [`${name} – Recurrence ${mt.length}`, ""];
    const boxes = [];
    const counts = {};
    for (const cat of cfg.categories) {
      const ct = mt.filter((t) => t.bone === cat.name);
      counts[cat.name] = ct.length;
      const groups = new Map();
      for (const t of ct) {
        if (!t.remarks || skip.has(t.remarks.toLowerCase())) continue;
        const k = remarkKey(t.remarks);
        const g = groups.get(k);
        if (g) g.n++; else groups.set(k, { text: t.remarks, n: 1 });
      }
      const remarks = [...groups.values()].sort((a, b) => b.n - a.n).map((g) => g.text);
      const lines = [];
      if (cat.show_versions) {
        const vers = [...new Set(mt.map((t) => t.version).filter((v) => v && !skip.has(v.toLowerCase())))];
        lines.push(...vers.slice(0, cfg.max_versions));
        if (vers.length) notes.push("Product versions: " + vers.join(", "));
      }
      lines.push(...remarks.slice(0, cfg.max_items_per_bone));
      if (remarks.length) { notes.push(cat.name + ":"); remarks.forEach((r) => notes.push("   - " + r)); }
      if (!lines.length) continue;
      const [bx, by, bw, bh] = cat.text_box;
      const fit = fitText(lines, bw * SX, bh * SY);
      boxes.push({ cat, x: bx * SX, y: by * SY, w: bw * SX, h: bh * SY, size: fit.size, lines: fit.lines,
        more: Math.max(0, remarks.length - cfg.max_items_per_bone) });
    }
    const upper = name.toUpperCase();
    return { name, upper, titleSize: upper.length <= 24 ? 36 : 28, count: mt.length, boxes, counts, notes: notes.join("\n") };
  }

  // ---------------------------------------------------------------------------
  // PowerPoint
  // ---------------------------------------------------------------------------
  async function downloadPpt() {
    const btn = $("#btnPpt");
    btn.disabled = true;
    btn.textContent = "Building PPT…";
    try {
      const pptx = new PptxGenJS();
      pptx.layout = "LAYOUT_WIDE"; // 13.33 x 7.5 in, same as the fishbone image
      pptx.title = "Fishbone RCA";
      const font = "Segoe UI";
      for (const m of modules) {
        const L = moduleLayout(m);
        const s = pptx.addSlide();
        s.addImage({ data: IMG, x: 0, y: 0, w: SLIDE_W, h: SLIDE_H });
        const [tx, ty, tw, th] = cfg.title_box;
        s.addText(L.upper, { x: tx * SX, y: ty * SY, w: tw * SX, h: th * SY, fontFace: font, fontSize: L.titleSize,
          bold: true, color: "C00000", align: "center", valign: "middle", margin: 0, wrap: false, isTextBox: true });
        const [rx, ry, rw, rh] = cfg.recurrence_box;
        s.addText(`Recurrence-${L.count}`, { x: rx * SX, y: ry * SY, w: rw * SX, h: rh * SY, fontFace: font, fontSize: 18,
          bold: true, color: "C00000", valign: "middle", margin: 0, wrap: false, isTextBox: true });
        for (const b of L.boxes) {
          if (b.cat.label_on_image === false && b.cat.label) {
            s.addText(b.cat.name, { x: b.cat.label[0] * SX, y: b.cat.label[1] * SY, w: 1.0, h: 0.3, fontFace: font, fontSize: 12,
              bold: true, color: b.cat.color, margin: 0, wrap: false, isTextBox: true });
          }
          const runs = b.lines.map((l, i) => ({ text: l, options: { breakLine: i < b.lines.length - 1 || b.more > 0, paraSpaceAfter: 3 } }));
          if (b.more) runs.push({ text: `+${b.more} more in notes`, options: { fontSize: 8, italic: true, color: "595959" } });
          s.addText(runs, { x: b.x, y: b.y, w: b.w, h: b.h, fontFace: font, fontSize: b.size, color: "000000", valign: "top",
            margin: 3, fill: { color: "FFFFFF", transparency: 30 }, isTextBox: true });
        }
        s.addNotes(L.notes);
      }
      saveBlob(await cleanZip(await pptx.write({ outputType: "arraybuffer" })), `Fishbone_RCA_${stamp()}.pptx`);
      toast(`Downloaded a PPT with ${modules.length} module slides`);
    } catch (e) {
      console.error(e);
      toast("The PPT could not be built: " + e.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Download PPT";
    }
  }

  // PptxGenJS writes empty folder entries into the zip; OneDrive / SharePoint can
  // refuse to open or co-edit such files, so rebuild the zip with files only.
  async function cleanZip(buf) {
    const src = await JSZip.loadAsync(buf);
    const out = new JSZip();
    const entries = [];
    src.forEach((path, f) => { if (!f.dir) entries.push([path, f]); });
    for (const [path, f] of entries) out.file(path, await f.async("uint8array"), { createFolders: false });
    return out.generateAsync({ type: "blob", compression: "DEFLATE",
      mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
  }

  function saveBlob(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  function downloadExcel() {
    const rows = tickets.map((t) => ({
      "Ticket ID": t.id, Module: t.module, "RCA Remarks": t.remarks, "Product Version": t.version, Bone: t.bone,
      "How it was sorted": overrides.has(t.idx) ? "Changed by hand" : t.auto === cfg.fallback_category ? "No keyword matched" : "Keyword match",
      Sheet: t.source,
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [{ wch: 12 }, { wch: 22 }, { wch: 70 }, { wch: 14 }, { wch: 22 }, { wch: 20 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, ws, "Tickets");
    const bones = cfg.categories.map((c) => c.name);
    const matrix = modules.map((m) => {
      const r = { Module: m };
      bones.forEach((b) => { r[b] = tickets.filter((t) => t.module === m && t.bone === b).length; });
      r.Total = tickets.filter((t) => t.module === m).length;
      return r;
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(matrix), "Module x Bone");
    XLSX.writeFile(wb, `Fishbone_RCA_tickets_${stamp()}.xlsx`);
  }

  function stamp() {
    const d = new Date(), p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  const pctX = (inch) => (inch / SLIDE_W) * 100 + "%";
  const pctY = (inch) => (inch / SLIDE_H) * 100 + "%";
  const fs = (pt) => pt * PT_TO_CQW + "cqw";

  function renderAll() {
    renderStats();
    renderModules();
    renderSlide();
    renderTotals();
    renderHeatmap();
    renderTickets();
  }

  function renderStats() {
    const unmatched = tickets.filter((t) => t.bone === cfg.fallback_category).length;
    const changed = overrides.size;
    $("#stats").innerHTML = `
      <div><dt>Tickets</dt><dd>${tickets.length}</dd></div>
      <div><dt>Modules</dt><dd>${modules.length}</dd></div>
      <div><dt>Not sorted onto a bone</dt><dd><button type="button" class="stat-link" id="showOthers">${unmatched}</button></dd></div>
      ${changed ? `<div><dt>Changed by hand</dt><dd>${changed}</dd></div>` : ""}`;
    $("#showOthers").onclick = () => {
      $("#boneFilter").value = cfg.fallback_category;
      $("#moduleFilter").value = "";
      renderTickets();
      $("#tickets").scrollIntoView({ behavior: "smooth", block: "start" });
    };
    $("#fileName").textContent = fileLabel;
  }

  function renderModules() {
    const max = Math.max(...modules.map((m) => tickets.filter((t) => t.module === m).length));
    $("#moduleList").innerHTML = modules.map((m) => {
      const n = tickets.filter((t) => t.module === m).length;
      return `<li><button type="button" data-m="${esc(m)}" aria-current="${m === selected}">
        <span class="name">${esc(m)}</span><span class="count">${n}</span>
        <span class="meter"><i style="width:${(n / max) * 100}%"></i></span></button></li>`;
    }).join("");
  }

  function renderSlide() {
    const L = moduleLayout(selected);
    const [tx, ty, tw, th] = cfg.title_box;
    const [rx, ry, rw, rh] = cfg.recurrence_box;
    let html = `
      <div class="t title" style="left:${pctX(tx * SX)};top:${pctY(ty * SY)};width:${pctX(tw * SX)};height:${pctY(th * SY)};font-size:${fs(L.titleSize)}">${esc(L.upper)}</div>
      <div class="t" style="left:${pctX(rx * SX)};top:${pctY(ry * SY)};width:${pctX(rw * SX)};height:${pctY(rh * SY)};font-size:${fs(18)}">Recurrence-${L.count}</div>`;
    for (const b of L.boxes) {
      if (b.cat.label_on_image === false && b.cat.label) {
        html += `<div class="lbl" style="left:${pctX(b.cat.label[0] * SX)};top:${pctY(b.cat.label[1] * SY)};font-size:${fs(12)};color:#${b.cat.color}">${esc(b.cat.name)}</div>`;
      }
      html += `<div class="box" style="left:${pctX(b.x)};top:${pctY(b.y)};width:${pctX(b.w)};height:${pctY(b.h)};font-size:${fs(b.size)}">` +
        b.lines.map((l) => `<p>${esc(l)}</p>`).join("") +
        (b.more ? `<p class="more" style="font-size:${fs(8)}">+${b.more} more in notes</p>` : "") + `</div>`;
    }
    const slide = $("#slide");
    slide.innerHTML = html;
    slide.setAttribute("aria-label", `Fishbone slide preview for ${L.name}, ${L.count} tickets`);

    $("#breakdownTitle").textContent = `${L.name}: tickets per bone`;
    $("#boneBreakdown").innerHTML = bars(L.counts, L.count);
  }

  function bars(counts, total) {
    return cfg.categories.map((c) => {
      const n = counts[c.name] || 0;
      return `<li class="${n ? "" : "zero"}"><span><span class="dot" style="background:#${c.color}"></span>${esc(c.name)}</span>
        <span class="n">${n}</span><span class="track"><i style="width:${total ? (n / total) * 100 : 0}%;background:#${c.color}"></i></span></li>`;
    }).join("");
  }

  function renderTotals() {
    const counts = {};
    cfg.categories.forEach((c) => { counts[c.name] = tickets.filter((t) => t.bone === c.name).length; });
    $("#boneTotals").innerHTML = bars(counts, tickets.length);
  }

  function renderHeatmap() {
    const bones = cfg.categories.map((c) => c.name);
    const cell = {};
    let max = 1;
    for (const t of tickets) {
      const k = t.module + "\u0000" + t.bone;
      cell[k] = (cell[k] || 0) + 1;
      max = Math.max(max, cell[k]);
    }
    const head = `<thead><tr><th>Module</th>${cfg.categories.map((c) =>
      `<th class="bone"><span style="background:#${c.color}"></span>${esc(c.name)}</th>`).join("")}<th class="num">Total</th></tr></thead>`;
    const body = modules.map((m) => {
      let total = 0;
      const tds = bones.map((b) => {
        const n = cell[m + "\u0000" + b] || 0;
        total += n;
        if (!n) return `<td class="num empty">–</td>`;
        const a = Math.round(12 + (n / max) * 60);
        return `<td class="num cell" style="background:color-mix(in srgb, ${color(b)} ${a}%, transparent);${a > 45 ? "color:#fff;font-weight:700" : ""}">${n}</td>`;
      }).join("");
      return `<tr data-m="${esc(m)}" title="Show ${esc(m)}"><td>${esc(m)}</td>${tds}<td class="num total">${total}</td></tr>`;
    }).join("");
    $("#heatmap").innerHTML = head + `<tbody>${body}</tbody>`;
  }

  function fillFilters() {
    $("#moduleFilter").innerHTML = `<option value="">All modules</option>` + modules.map((m) => `<option>${esc(m)}</option>`).join("");
    $("#boneFilter").innerHTML = `<option value="">All bones</option>` + cfg.categories.map((c) => `<option>${esc(c.name)}</option>`).join("");
  }

  function renderTickets() {
    const q = $("#search").value.trim().toLowerCase();
    const mf = $("#moduleFilter").value;
    const bf = $("#boneFilter").value;
    const list = tickets.filter((t) =>
      (!mf || t.module === mf) && (!bf || t.bone === bf) &&
      (!q || t.remarks.toLowerCase().includes(q) || t.id.toLowerCase().includes(q)));
    const opts = cfg.categories.map((c) => c.name);
    const rows = list.slice(0, MAX_TABLE_ROWS).map((t) => `
      <tr class="${overrides.has(t.idx) ? "changed" : ""}">
        <td>${esc(t.id)}</td><td>${esc(t.module)}</td>
        <td class="remark">${esc(t.remarks || "—")}</td><td>${esc(t.version)}</td>
        <td><span class="dot" style="background:${color(t.bone)}"></span><select data-i="${t.idx}" aria-label="Bone for ticket ${esc(t.id)}">
          ${opts.map((o) => `<option${o === t.bone ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>
          ${overrides.has(t.idx) ? `<span class="tag">changed</span>` : ""}</td>
      </tr>`).join("");
    $("#tickets").innerHTML = `<thead><tr><th>Ticket ID</th><th>Module</th><th>RCA remarks</th><th>Version</th><th>Bone</th></tr></thead><tbody>${rows}</tbody>`;
    $("#ticketNote").textContent = list.length > MAX_TABLE_ROWS
      ? `Showing the first ${MAX_TABLE_ROWS} of ${list.length} tickets. Use the search or filters to narrow the list.`
      : list.length ? "" : "No tickets match these filters.";
  }

  // ---------------------------------------------------------------------------
  // Keyword editor
  // ---------------------------------------------------------------------------
  function openKeywords() {
    $("#kwGrid").innerHTML = cfg.categories.filter((c) => c.name !== cfg.fallback_category).map((c) => `
      <label><span><span class="dot" style="background:#${c.color}"></span>${esc(c.name)}</span>
      <textarea data-cat="${esc(c.name)}" spellcheck="false">${esc((c.keywords || []).join("\n"))}</textarea></label>`).join("");
    $("#kwDialog").showModal();
  }

  function saveKeywords() {
    const saved = {};
    document.querySelectorAll("#kwGrid textarea").forEach((ta) => {
      saved[ta.dataset.cat] = ta.value.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
    });
    try { localStorage.setItem(KW_STORE, JSON.stringify(saved)); } catch (e) { /* private mode */ }
    cfg.categories.forEach((c) => { if (saved[c.name]) c.keywords = saved[c.name]; });
    sortAll();
    renderAll();
    toast("Keywords saved and tickets re-sorted");
  }

  function resetKeywords() {
    try { localStorage.removeItem(KW_STORE); } catch (e) { /* ignore */ }
    cfg = buildConfig();
    $("#kwDialog").close();
    sortAll();
    renderAll();
    toast("Keywords reset to the defaults in config.js");
  }

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------
  async function handleFiles(fileList) {
    const files = [...fileList];
    if (!files.length) return;
    const err = $("#error");
    err.hidden = true;
    try {
      const { rows, skipped } = await readFiles(files);
      if (!rows.length) {
        throw new Error(skipped.length
          ? `No sheet has both a Modules column and an RCA Remarks column (checked ${skipped.join(", ")}).`
          : "The file has no rows.");
      }
      const kept = applyFilters(rows);
      if (!kept.length) throw new Error("No tickets left after keeping only Closed, Level 1 / Level 2 tickets. Check the Status and Service Level values, or the filters in config.js.");
      overrides.clear();
      tickets = kept.map((r, i) => ({ ...r, idx: i }));
      modules = [...new Set(tickets.map((t) => t.module))];
      selected = modules[0];
      fileLabel = files.map((f) => f.name).join(", ") + (rows.length !== kept.length ? `  (${rows.length - kept.length} rows filtered out)` : "");
      sortAll();
      fillFilters();
      $("#search").value = "";
      $("#empty").hidden = true;
      $("#report").hidden = false;
      $("#actions").hidden = false;
      renderAll();
      if (skipped.length) toast(`Skipped sheets without the needed columns: ${skipped.join(", ")}`);
    } catch (e) {
      console.error(e);
      $("#empty").hidden = false;
      $("#report").hidden = true;
      $("#actions").hidden = true;
      err.textContent = e.message || String(e);
      err.hidden = false;
    }
  }

  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3500);
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------
  const dz = $("#dropzone");
  $("#fileInput").addEventListener("change", (e) => { handleFiles(e.target.files); e.target.value = ""; });
  $("#fileInput2").addEventListener("change", (e) => { handleFiles(e.target.files); e.target.value = ""; });
  ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, () => dz.classList.remove("over")));
  dz.addEventListener("drop", (e) => { e.preventDefault(); handleFiles(e.dataTransfer.files); });
  // dropping a file anywhere once a report is open loads it too
  document.addEventListener("dragover", (e) => e.preventDefault());
  document.addEventListener("drop", (e) => { if (!dz.contains(e.target)) { e.preventDefault(); handleFiles(e.dataTransfer.files); } });

  $("#moduleList").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-m]");
    if (!b) return;
    selected = b.dataset.m;
    renderModules();
    renderSlide();
    $("#moduleList").querySelector(`button[aria-current="true"]`)?.focus();
  });
  $("#moduleList").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const i = modules.indexOf(selected) + (e.key === "ArrowDown" ? 1 : -1);
    if (i < 0 || i >= modules.length) return;
    selected = modules[i];
    renderModules();
    renderSlide();
    $("#moduleList").querySelector(`button[aria-current="true"]`)?.focus();
  });
  $("#heatmap").addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-m]");
    if (!tr) return;
    selected = tr.dataset.m;
    renderModules();
    renderSlide();
    $("#slide").scrollIntoView({ behavior: "smooth", block: "center" });
  });

  $("#tickets").addEventListener("change", (e) => {
    const sel = e.target.closest("select[data-i]");
    if (!sel) return;
    const t = tickets[+sel.dataset.i];
    if (sel.value === t.auto) overrides.delete(t.idx); else overrides.set(t.idx, sel.value);
    t.bone = sel.value;
    const tr = sel.closest("tr");
    tr.classList.toggle("changed", overrides.has(t.idx));
    sel.previousElementSibling.style.background = color(t.bone);
    tr.querySelector(".tag")?.remove();
    if (overrides.has(t.idx)) sel.insertAdjacentHTML("afterend", ` <span class="tag">changed</span>`);
    renderStats();
    renderSlide();
    renderTotals();
    renderHeatmap();
  });
  ["input", "change"].forEach((ev) => {
    $("#search").addEventListener(ev, renderTickets);
  });
  $("#moduleFilter").addEventListener("change", renderTickets);
  $("#boneFilter").addEventListener("change", renderTickets);

  $("#btnPpt").addEventListener("click", downloadPpt);
  $("#btnExcel").addEventListener("click", downloadExcel);
  $("#btnKeywords").addEventListener("click", openKeywords);
  $("#kwCancel").addEventListener("click", () => $("#kwDialog").close());
  $("#kwReset").addEventListener("click", resetKeywords);
  $("#kwForm").addEventListener("submit", saveKeywords);
})();
