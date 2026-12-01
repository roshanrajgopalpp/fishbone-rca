/*
 * Page controller: upload + header check, slide viewer, ticket corrections,
 * keyword editor and downloads. Uses data.js, deck.js and render.js.
 */
(() => {
  "use strict";
  const RCA = window.RCA;
  const BASE = window.FISHBONE_CONFIG;
  const KW_STORE = "rca-keywords";
  const DETAILS_STORE = "rca-report-details";
  const MAX_TABLE_ROWS = 400;

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let cfg = buildConfig();
  let tickets = [];      // every ticket whose RCA Remarks is not N/A
  let stats = null;
  let slides = [];
  let current = 0;
  let fileLabel = "";
  const overrides = new Map(); // ticket index -> bone chosen by hand

  // Images: data URLs for the PPT, blob URLs for the page (lighter for the DOM)
  const DATA_IMAGES = { ...window.TEMPLATE_IMAGES, fishbone: window.FISHBONE_IMAGE };
  const PAGE_IMAGES = { ...DATA_IMAGES };
  const imagesReady = Promise.all(Object.entries(DATA_IMAGES).map(async ([k, v]) => {
    try { PAGE_IMAGES[k] = URL.createObjectURL(await (await fetch(v)).blob()); } catch (e) { /* keep data URL */ }
  }));
  document.documentElement.style.setProperty("--fish", `url("${window.FISHBONE_IMAGE}")`);

  function buildConfig() {
    const c = JSON.parse(JSON.stringify(BASE));
    try {
      const saved = JSON.parse(localStorage.getItem(KW_STORE) || "null");
      if (saved) c.categories.forEach((cat) => { if (Array.isArray(saved[cat.name])) cat.keywords = saved[cat.name]; });
    } catch (e) { /* storage unavailable */ }
    return c;
  }
  const boneColor = (name) => "#" + ((cfg.categories.find((c) => c.name === name) || {}).color || "595959");

  // ---------------------------------------------------------------------------
  // Required headers checklist
  // ---------------------------------------------------------------------------
  function renderChecklist(missing = null) {
    const req = Object.values(cfg.columns).filter((c) => c.required).map((c) => c.header);
    $("#requiredList").innerHTML = req.map((h) => {
      const cls = missing === null ? "" : missing.includes(h) ? "missing" : "present";
      return `<li class="${cls}">${esc(h)}</li>`;
    }).join("");
  }

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------
  async function handleFile(file, opts = {}) {
    if (!file) return;
    const err = $("#error");
    err.hidden = true;
    renderChecklist();
    try {
      const res = await RCA.readTickets(file, cfg);
      if (!res.ok) {
        showEmpty();
        renderChecklist(res.missing);
        err.innerHTML = `
          <h3>${esc(file.name)} can’t be used: ${res.missing.length} required ${res.missing.length === 1 ? "column is" : "columns are"} missing</h3>
          <p>Missing: <b>${res.missing.map(esc).join(", ")}</b></p>
          <p>Add ${res.missing.length === 1 ? "this header" : "these headers"} to the first row of the sheet (spelling must match; capitals and spaces don’t matter) and upload the file again.</p>
          ${res.found.length ? `<p class="found">Columns found${res.sheetName ? ` in sheet “${esc(res.sheetName)}”` : ""}: ${res.found.map(esc).join(", ")}</p>` : ""}`;
        err.hidden = false;
        return;
      }
      if (!res.rows.length) {
        showEmpty();
        err.innerHTML = `<h3>No tickets to report on</h3><p>The sheet has the right columns, but no L1/L2 tickets with an RCA remark` +
          ` (${res.notL1L2} non-L1/L2 tickets skipped, ${res.excluded} with RCA Remarks = N/A ignored).</p>`;
        err.hidden = false;
        return;
      }
      overrides.clear();
      tickets = res.rows.map((t, i) => ({ ...t, idx: i }));
      stats = RCA.computeStats(tickets, cfg, res.has);
      fileLabel = `${file.name} (sheet “${res.sheetName}”)` +
        (res.notL1L2 ? ` · ${res.notL1L2} non-L1/L2 ticket${res.notL1L2 === 1 ? "" : "s"} skipped` : "") +
        (res.excluded ? ` · ${res.excluded} ticket${res.excluded === 1 ? "" : "s"} with RCA Remarks = N/A ignored` : "");
      $("#periodHint").textContent = stats.period
        ? `Leave empty to use “${stats.period}” from the Created Time column.`
        : "Add a Created Time column to fill this in automatically.";
      $("#period").placeholder = stats.period || "e.g. Oct 2025 to Mar 2026";
      sortAll();
      fillFilters();
      $("#empty").hidden = true;
      $("#report").hidden = false;
      $("#actions").hidden = false;
      current = 0;
      await imagesReady;
      rebuild();
      const summary = { tickets: tickets.length, modules: stats.modules.length };
      if (!opts.skipSave) {
        if (RCA.onAccepted) RCA.onAccepted(file, summary);           // signed in: store in Supabase
        else RCA.history.save(file, summary).then(renderRecent)      // no login: keep in this browser
          .catch((e) => console.warn("Could not keep this file in Recent uploads:", e));
      }
      toast(`Loaded ${tickets.length.toLocaleString("en-US")} tickets in ${stats.effects.length} issue effects` +
        (res.excluded ? `; ${res.excluded} with RCA = N/A ignored` : ""));
    } catch (e) {
      console.error(e);
      showEmpty();
      err.innerHTML = `<h3>The file couldn’t be read</h3><p>${esc(e.message || e)}</p><p>Save it as .xlsx and try again.</p>`;
      err.hidden = false;
    }
  }

  function showEmpty() {
    $("#empty").hidden = false;
    $("#report").hidden = true;
    $("#actions").hidden = true;
  }

  function sortAll() {
    const classify = RCA.makeClassifier(cfg);
    for (const t of tickets) {
      t.auto = classify(t.remarks);
      t.bone = overrides.get(t.idx) || t.auto;
    }
  }

  // ---------------------------------------------------------------------------
  // Report details (period + optional totals), remembered in this browser
  // ---------------------------------------------------------------------------
  const detailInputs = { period: "#period" };
  function readDetails() {
    const d = {};
    for (const [k, sel] of Object.entries(detailInputs)) d[k] = $(sel).value.trim();
    return d;
  }
  function loadDetails() {
    try {
      const d = JSON.parse(localStorage.getItem(DETAILS_STORE) || "{}");
      for (const [k, sel] of Object.entries(detailInputs)) if (d[k]) $(sel).value = d[k];
    } catch (e) { /* ignore */ }
  }
  let detailsTimer;
  function onDetailsChange() {
    clearTimeout(detailsTimer);
    detailsTimer = setTimeout(() => {
      try { localStorage.setItem(DETAILS_STORE, JSON.stringify(readDetails())); } catch (e) { /* ignore */ }
      rebuild();
    }, 300);
  }

  // ---------------------------------------------------------------------------
  // Deck + viewer
  // ---------------------------------------------------------------------------
  function rebuild() {
    const d = readDetails();
    stats.effects = RCA.effectGroups(tickets);
    slides = RCA.buildDeck(tickets, stats, cfg, { period: d.period });
    current = Math.min(current, slides.length - 1);
    renderStats();
    renderDashboard();
    renderThumbs();
    renderJump();
    show(current);
    renderTickets();
  }

  function renderStats() {
    const unmatched = tickets.filter((t) => t.bone === cfg.fallback_category).length;
    $("#stats").innerHTML = `
      <div><dt>Slides in the PPT</dt><dd>${slides.length}</dd></div>
      <div><dt>RCA remarks not sorted onto a bone</dt><dd>${unmatched}</dd></div>
      ${overrides.size ? `<div><dt>Changed by hand</dt><dd>${overrides.size}</dd></div>` : ""}`;
    $("#fileName").textContent = fileLabel;
  }

  function renderThumbs() {
    const list = $("#thumbs");
    list.innerHTML = "";
    slides.forEach((s, i) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.i = i;
      b.setAttribute("aria-label", `Slide ${i + 1}: ${s.name}`);
      b.innerHTML = `<span class="num">${i + 1}</span><span class="mini"></span>`;
      b.querySelector(".mini").appendChild(RCA.renderSlideHTML(s, PAGE_IMAGES));
      li.appendChild(b);
      list.appendChild(li);
    });
  }

  function renderJump() {
    const seen = new Set();
    const opts = [`<option value="">Go to module…</option>`];
    slides.forEach((s, i) => {
      if (s.module && !seen.has(s.module)) {
        seen.add(s.module);
        opts.push(`<option value="${i}">${esc(s.module)}</option>`);
      }
    });
    $("#jump").innerHTML = opts.join("");
  }

  function show(i) {
    if (!slides.length) return;
    current = Math.max(0, Math.min(slides.length - 1, i));
    const stage = $("#stage");
    stage.innerHTML = "";
    stage.appendChild(RCA.renderSlideHTML(slides[current], PAGE_IMAGES));
    stage.setAttribute("aria-label", `Slide ${current + 1} of ${slides.length}: ${slides[current].name}`);
    $("#counter").textContent = `${current + 1} / ${slides.length}`;
    $("#prev").disabled = current === 0;
    $("#next").disabled = current === slides.length - 1;
    $("#notes").textContent = slides[current].notes ? "Speaker notes are included in the PPT for this slide." : "";
    document.querySelectorAll("#thumbs button").forEach((b) => {
      const on = +b.dataset.i === current;
      b.setAttribute("aria-current", on);
      if (on) b.scrollIntoView({ block: "nearest" });
    });
  }

  // ---------------------------------------------------------------------------
  // Dashboard (same figures as the overview slides, from RCA.computeStats)
  // ---------------------------------------------------------------------------
  const num = (n) => n.toLocaleString("en-US");
  const pct = (n, total) => { const v = total ? (n / total) * 100 : 0; return v > 0 && v < 1 ? "&lt;1%" : Math.round(v) + "%"; };

  function hbar(list, colors, label) {
    return RCA.chartSVG({ t: "bar", dir: "h", w: 6.4, h: Math.max(1.2, list.length * 0.42 + 0.1), label,
      labels: list.map((x) => x[0]), values: list.map((x) => x[1]), colors, labelPos: "outEnd" });
  }

  function panel(title, lead, body, wide = false) {
    return `<section class="dpanel${wide ? " wide" : ""}"><h2>${esc(title)}</h2>${lead ? `<p class="lead">${lead}</p>` : ""}${body}</section>`;
  }

  function effectsTable() {
    const rows = [];
    for (const p of RCA.rcaPlan(tickets, cfg)) {
      const head = new Set(p.headEffects);
      for (const e of p.effects) {
        const factors = RCA.boneFactors(e.tickets).slice(0, 3)
          .map((f) => `<span class="dot" style="background:${boneColor(mode(f, e))}"></span>${esc(f.label)}${f.n > 1 ? ` (×${f.n})` : ""}`);
        const where = head.has(e) ? `<span class="pill on">Fish head</span>` : `<span class="pill">${p.small ? "Other modules log" : "Notes + issue log"}</span>`;
        rows.push(`<tr><td>${esc(p.module)}</td><td>${esc(e.text)}</td><td class="num">${e.n}</td><td>${factors.join("<br>")}</td><td>${where}</td></tr>`);
      }
    }
    return `<div class="scroll"><table class="mini-table effects"><thead><tr><th>Module</th><th>Issue effect</th><th>Tickets</th><th>Main factors</th><th>In the PPT</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  }
  // bone of the tickets behind one factor (for the coloured dot)
  function mode(f, e) {
    const t = e.tickets.find((x) => x.remarks === f.full);
    return t ? t.bone : cfg.fallback_category;
  }

  function renderDashboard() {
    const S = stats, T = S.total, BAR = RCA.BAR_COLORS, C = RCA.COLORS;
    const kpi = (label, n, note, color) =>
      `<div class="kpi" style="--k:#${color}"><span class="kpi-n">${num(n)}</span><span class="kpi-l">${label}</span>${note ? `<span class="kpi-s">${note}</span>` : ""}</div>`;
    $("#kpis").innerHTML =
      kpi("Tickets considered for RCA", T, S.period || "RCA Remarks = N/A are left out", C.teal) +
      (S.has.status ? kpi("Tickets closed", S.closed, `${pct(S.closed, T)} of these tickets`, C.red) : "") +
      (S.has.engg ? kpi("Assigned to engineering", S.engg, `${pct(S.engg, T)} had Engg Involved = Yes`, C.orange) : "") +
      kpi("Issue effects", S.effects.length, "shown at the fish heads", C.gold) +
      kpi("Modules", S.modules.length, "", "1A1A8C");

    const mods = S.modules.slice(0, cfg.top_modules);
    const cust = S.customers.slice(0, cfg.top_customers);
    const types = S.types.slice(0, cfg.top_ticket_types);
    let vers = S.versions.slice();
    if (vers.length > cfg.top_versions) {
      vers = [...vers.slice(0, cfg.top_versions), ["Others", vers.slice(cfg.top_versions).reduce((a, v) => a + v[1], 0)]];
    }
    const vt = vers.reduce((a, v) => a + v[1], 0);
    const teams = S.enggByTeam.filter(([t]) => t);
    const b = (s) => `<b>${esc(s)}</b>`;

    let html = "";
    html += panel(`Top ${mods.length} modules`,
      mods.length ? `${b(mods[0][0])} reported the most tickets: ${b(num(mods[0][1]))} (${pct(mods[0][1], T)} of all tickets).` : "",
      hbar(mods, BAR, "Tickets per module"));
    if (S.has.engg) html += panel("Tickets assigned to Engg team",
      `${b(num(S.engg))} tickets (${pct(S.engg, T)}) had Engg Involved = Yes, across ${b(S.enggByModule.length)} modules.` +
      (teams.length ? ` By team: ${teams.map(([t, n]) => `${esc(t)} ${num(n)}`).join(", ")}.` : ""),
      S.engg ? hbar(S.enggByModule.slice(0, 10), [C.orange], "Engineering tickets per module") : `<p class="sub">No engineering tickets.</p>`);
    const effs = S.effects.slice(0, 10);
    html += panel(`Top ${effs.length} issue effects`,
      effs.length ? `${b(effs[0].text)} is the most common effect: ${b(num(effs[0].n))} tickets (${pct(effs[0].n, T)}).` : "",
      hbar(effs.map((e) => [e.text.length > 38 ? e.text.slice(0, 37) + "…" : e.text, e.n]), ["4361C2"], "Tickets per issue effect"));
    html += panel(`Top ${cust.length} customers`,
      cust.length ? `${b(cust[0][0])} reported the most tickets: ${b(num(cust[0][1]))} (${pct(cust[0][1], T)}).` : "",
      hbar(cust, ["2E8597"], "Tickets per customer"));
    html += panel("Version wise tickets",
      vers.length ? `Most issues: version ${b(vers[0][0])} with ${b(num(vers[0][1]))} tickets (${pct(vers[0][1], vt)}).` : "",
      `<div class="pie-wrap">${RCA.chartSVG({ t: "pie", w: 3.4, h: 4.6, labels: vers.map((v) => v[0]), values: vers.map((v) => v[1]), colors: BAR, label: "Tickets per version" })}
        <table class="mini-table"><thead><tr><th>Version</th><th>Tickets</th><th>Share</th></tr></thead><tbody>
        ${vers.map(([v, n], i) => `<tr><td><span class="dot" style="background:#${BAR[i % BAR.length]}"></span>${esc(v)}</td><td>${num(n)}</td><td>${pct(n, vt)}</td></tr>`).join("")}
        </tbody></table></div>`);
    if (S.has.type && types.length) html += panel(`Top ${types.length} ticket types`,
      types.length ? `${b(types[0][0])} is the most common ticket type: ${b(num(types[0][1]))} tickets (${pct(types[0][1], T)}).` : "",
      RCA.chartSVG({ t: "bar", dir: "v", w: 13, h: 5.2, labels: types.map((x) => x[0]), values: types.map((x) => x[1]),
        colors: BAR, labelPos: "outEnd", label: "Tickets per ticket type" }), true);
    html += panel("Issue effects by module",
      "Each module has one fishbone: its issue effects are written at the fish head and the factors (RCA remarks, each repeated issue once) on the bones.",
      effectsTable(), true);
    $("#dash").innerHTML = html;
  }

  // ---------------------------------------------------------------------------
  // Tickets tab
  // ---------------------------------------------------------------------------
  function fillFilters() {
    const mods = [...new Set(tickets.map((t) => t.module))];
    $("#moduleFilter").innerHTML = `<option value="">All modules</option>` + mods.map((m) => `<option>${esc(m)}</option>`).join("");
    $("#boneFilter").innerHTML = `<option value="">All bones</option>` + cfg.categories.map((c) => `<option>${esc(c.name)}</option>`).join("");
    $("#search").value = "";
  }

  function renderTickets() {
    const q = $("#search").value.trim().toLowerCase();
    const mf = $("#moduleFilter").value, bf = $("#boneFilter").value;
    const list = tickets.filter((t) => (!mf || t.module === mf) && (!bf || t.bone === bf) &&
      (!q || [t.remarks, t.id, t.account, t.description, t.effect].some((v) => v.toLowerCase().includes(q))));
    const opts = cfg.categories.map((c) => c.name);
    const rows = list.slice(0, MAX_TABLE_ROWS).map((t) => `
      <tr class="${overrides.has(t.idx) ? "changed" : ""}">
        <td>${esc(t.id)}</td><td>${esc(t.module)}</td><td>${esc(t.account)}</td>
        <td class="remark">${esc(t.effect)}</td><td class="remark">${esc(t.remarks || "—")}</td><td>${esc(t.version)}</td>
        <td><span class="dot" style="background:${boneColor(t.bone)}"></span><select data-i="${t.idx}" aria-label="Bone for ticket ${esc(t.id)}">
          ${opts.map((o) => `<option${o === t.bone ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>
          ${overrides.has(t.idx) ? `<span class="tag">changed</span>` : ""}</td>
      </tr>`).join("");
    $("#tickets").innerHTML = `<thead><tr><th>Ticket ID</th><th>Module</th><th>Customer</th><th>Issue effect</th><th>RCA remarks</th><th>Version</th><th>Bone</th></tr></thead><tbody>${rows}</tbody>`;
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
    try { localStorage.setItem(KW_STORE, JSON.stringify(saved)); } catch (e) { /* ignore */ }
    cfg.categories.forEach((c) => { if (saved[c.name]) c.keywords = saved[c.name]; });
    sortAll();
    rebuild();
    toast("Keywords saved and tickets re-sorted");
  }
  function resetKeywords() {
    try { localStorage.removeItem(KW_STORE); } catch (e) { /* ignore */ }
    cfg = buildConfig();
    $("#kwDialog").close();
    sortAll();
    rebuild();
    toast("Keywords reset to the defaults in config.js");
  }

  // ---------------------------------------------------------------------------
  // Downloads
  // ---------------------------------------------------------------------------
  function stamp() {
    const d = new Date(), p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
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

  async function downloadPpt() {
    const btn = $("#btnPpt");
    btn.disabled = true;
    btn.textContent = "Building PPT…";
    try {
      const blob = await RCA.buildPptxBlob(slides, DATA_IMAGES, { title: cfg.deck_title });
      saveBlob(blob, `RCA_Report_${stamp()}.pptx`);
      toast(`Downloaded the PPT (${slides.length} slides)`);
    } catch (e) {
      console.error(e);
      toast("The PPT could not be built: " + e.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Download PPT";
    }
  }

  function downloadExcel() {
    const rows = tickets.map((t) => ({
      "Ticket ID": t.id, Modules: t.module, "Account Name (Ticket)": t.account, "Issue Effect": t.effect,
      "RCA Remarks": t.remarks, "Product Version": t.version, "Ticket Description": t.description, Bone: t.bone,
      "How it was sorted": overrides.has(t.idx) ? "Changed by hand" : t.auto === cfg.fallback_category ? "No keyword matched" : "Keyword match",
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [{ wch: 11 }, { wch: 22 }, { wch: 22 }, { wch: 45 }, { wch: 55 }, { wch: 14 }, { wch: 60 }, { wch: 22 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, ws, "Tickets");
    const mods = [...new Set(tickets.map((t) => t.module))];
    const matrix = mods.map((m) => {
      const r = { Module: m };
      cfg.categories.forEach((c) => { r[c.name] = tickets.filter((t) => t.module === m && t.bone === c.name).length; });
      r.Total = tickets.filter((t) => t.module === m).length;
      return r;
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(matrix), "Module x Bone");
    XLSX.writeFile(wb, `RCA_sorted_tickets_${stamp()}.xlsx`);
  }

  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 4500);
  }

  // ---------------------------------------------------------------------------
  // Theme toggle (light = white, dark), remembered in this browser
  // ---------------------------------------------------------------------------
  function setTheme(theme) {
    const dark = theme === "dark";
    if (dark) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    try { localStorage.setItem("rca-theme", dark ? "dark" : "light"); } catch (e) { /* ignore */ }
    const btn = $("#themeToggle");
    btn.setAttribute("aria-pressed", dark);
    btn.setAttribute("aria-label", dark ? "Dark theme on. Switch to light theme" : "Light theme on. Switch to dark theme");
    $("#themeLabel").textContent = dark ? "Dark" : "Light";
  }

  // ---------------------------------------------------------------------------
  // Recent uploads (last 10, stored in this browser)
  // ---------------------------------------------------------------------------
  const when = (ms) => new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");

  async function renderRecent() {
    let items = [];
    try { items = await RCA.history.list(); } catch (e) { /* storage unavailable */ }
    const html = items.length
      ? `<ul class="recent-list">${items.map((it) => `
          <li>
            <span class="fname" title="${esc(it.name)}">${esc(it.name)}</span>
            <span class="btns">
              <button type="button" class="primary" data-act="open" data-id="${it.id}">Open</button>
              <button type="button" class="ghost" data-act="download" data-id="${it.id}">Download</button>
              <button type="button" class="ghost" data-act="remove" data-id="${it.id}" aria-label="Remove ${esc(it.name)}">Remove</button>
            </span>
            <span class="meta">${when(it.savedAt)} · ${kb(it.size)}${it.tickets != null ? ` · ${it.tickets} tickets, ${it.modules} modules` : ""}</span>
          </li>`).join("")}</ul>`
      : `<p class="recent-empty">No files yet. Files you open here will be listed so you can open or download them again.</p>`;
    $("#recentEmpty").innerHTML = html;
    $("#recentDlgList").innerHTML = html;
  }

  async function onRecentClick(e) {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const id = +btn.dataset.id;
    const item = await RCA.history.get(id);
    if (!item) { renderRecent(); return; }
    const file = new File([item.data], item.name, { type: item.type || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    if (btn.dataset.act === "open") {
      if ($("#recentDialog").open) $("#recentDialog").close();
      handleFile(file);
    } else if (btn.dataset.act === "download") {
      saveBlob(file, item.name);
    } else if (btn.dataset.act === "remove") {
      await RCA.history.remove(id);
      renderRecent();
      toast(`Removed ${item.name} from Recent uploads`);
    }
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------
  const dz = $("#dropzone");
  $("#fileInput").addEventListener("change", (e) => { handleFile(e.target.files[0]); e.target.value = ""; });
  $("#fileInput2").addEventListener("change", (e) => { handleFile(e.target.files[0]); e.target.value = ""; });
  ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, () => dz.classList.remove("over")));
  dz.addEventListener("drop", (e) => { e.preventDefault(); handleFile(e.dataTransfer.files[0]); });
  document.addEventListener("dragover", (e) => e.preventDefault());
  document.addEventListener("drop", (e) => {
    e.preventDefault();
    const builderOnScreen = !$("#empty").hidden || !$("#report").hidden;
    if (builderOnScreen && !dz.contains(e.target)) handleFile(e.dataTransfer.files[0]);
  });

  // tabs
  const tabs = [["#tabDash", "#panelDash"], ["#tabSlides", "#panelSlides"], ["#tabTickets", "#panelTickets"]];
  tabs.forEach(([tab, panel]) => $(tab).addEventListener("click", () => {
    tabs.forEach(([t, p]) => { $(t).setAttribute("aria-selected", t === tab); $(p).hidden = p !== panel; });
  }));

  // viewer
  $("#thumbs").addEventListener("click", (e) => { const b = e.target.closest("button[data-i]"); if (b) show(+b.dataset.i); });
  $("#prev").addEventListener("click", () => show(current - 1));
  $("#next").addEventListener("click", () => show(current + 1));
  $("#jump").addEventListener("change", (e) => { if (e.target.value !== "") show(+e.target.value); e.target.value = ""; });
  $("#present").addEventListener("click", () => $("#stage").requestFullscreen?.());
  $("#stage").addEventListener("click", () => { if (document.fullscreenElement) show(current + 1); });
  document.addEventListener("keydown", (e) => {
    if ($("#report").hidden || $("#panelSlides").hidden) return;
    if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName) || $("#kwDialog").open) return;
    if (e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && document.fullscreenElement)) { e.preventDefault(); show(current + 1); }
    if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); show(current - 1); }
    if (e.key === "Home") show(0);
    if (e.key === "End") show(slides.length - 1);
  });

  // report details
  Object.values(detailInputs).forEach((sel) => $(sel).addEventListener("input", onDetailsChange));

  // tickets
  $("#tickets").addEventListener("change", (e) => {
    const sel = e.target.closest("select[data-i]");
    if (!sel) return;
    const t = tickets[+sel.dataset.i];
    if (sel.value === t.auto) overrides.delete(t.idx); else overrides.set(t.idx, sel.value);
    t.bone = sel.value;
    rebuild();
  });
  $("#search").addEventListener("input", renderTickets);
  $("#moduleFilter").addEventListener("change", renderTickets);
  $("#boneFilter").addEventListener("change", renderTickets);

  // header buttons
  $("#btnPpt").addEventListener("click", downloadPpt);
  $("#btnExcel").addEventListener("click", downloadExcel);
  $("#btnKeywords").addEventListener("click", openKeywords);
  $("#kwCancel").addEventListener("click", () => $("#kwDialog").close());
  $("#kwReset").addEventListener("click", resetKeywords);
  $("#kwForm").addEventListener("submit", saveKeywords);

  $("#themeToggle").addEventListener("click", () =>
    setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
  $("#recentEmpty").addEventListener("click", onRecentClick);
  $("#recentDlgList").addEventListener("click", onRecentClick);
  $("#btnRecent").addEventListener("click", () => {
    if (RCA.openUploads) { RCA.openUploads(); return; }                // signed in as admin: Uploads tab
    renderRecent(); $("#recentDialog").showModal();
  });
  $("#recentClose").addEventListener("click", () => $("#recentDialog").close());

  setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  renderChecklist();
  loadDetails();

  // Used by auth.js (login / portals)
  RCA.app = {
    handleFile, toast, saveBlob, esc,
    config: () => cfg,
    // show the report builder start screen (or the open report)
    showBuilder(withRecent) {
      document.querySelector(".recent").hidden = !withRecent;
      if (tickets.length && $("#empty").hidden) { $("#report").hidden = false; $("#actions").hidden = false; }
      else { $("#empty").hidden = false; }
      if (withRecent) renderRecent();
    },
    hideBuilder() { $("#empty").hidden = true; $("#report").hidden = true; $("#actions").hidden = true; },
    reset() { tickets = []; overrides.clear(); slides = []; $("#report").hidden = true; $("#actions").hidden = true; },
  };
})();
