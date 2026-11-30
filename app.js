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
  let tickets = [];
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
    $("#requiredList").innerHTML = Object.values(cfg.required_columns).map((h) => {
      const cls = missing === null ? "" : missing.includes(h) ? "missing" : "present";
      return `<li class="${cls}">${esc(h)}</li>`;
    }).join("");
  }

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------
  async function handleFile(file) {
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
      const { kept } = RCA.applyFilters(res.rows, cfg);
      if (!kept.length) {
        showEmpty();
        err.innerHTML = `<h3>No tickets to report on</h3><p>The sheet has the right columns, but no rows with a module${
          res.optionalFound.includes("status") ? ", or no Closed Level 1 / Level 2 tickets" : ""}.</p>`;
        err.hidden = false;
        return;
      }
      overrides.clear();
      tickets = kept.map((t, i) => ({ ...t, idx: i }));
      const dropped = res.rows.length - kept.length;
      fileLabel = `${file.name} (sheet “${res.sheetName}”)${dropped ? `, ${dropped} rows filtered out` : ""}`;
      sortAll();
      fillFilters();
      $("#empty").hidden = true;
      $("#report").hidden = false;
      $("#actions").hidden = false;
      current = 0;
      await imagesReady;
      rebuild();
      const extras = [];
      if (!res.optionalFound.includes("ticket_type")) extras.push("Ticket Type");
      if (!res.optionalFound.includes("team")) extras.push("Assigned Team");
      toast(`Loaded ${tickets.length} tickets` + (extras.length ? `. Add ${extras.join(" / ")} columns for the extra slides.` : ""));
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
  const detailInputs = { period: "#period", handled: "#figHandled", closed: "#figClosed", assigned: "#figAssigned" };
  function readDetails() {
    const d = {};
    for (const [k, sel] of Object.entries(detailInputs)) d[k] = $(sel).value.trim();
    return d;
  }
  function loadDetails() {
    try {
      const d = JSON.parse(localStorage.getItem(DETAILS_STORE) || "{}");
      for (const [k, sel] of Object.entries(detailInputs)) if (d[k]) $(sel).value = d[k];
      if (Object.values(d).some(Boolean)) $("#detailsForm").open = false;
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
    slides = RCA.buildDeck(tickets, cfg, { period: d.period,
      figures: { handled: d.handled, closed: d.closed, assigned: d.assigned } });
    current = Math.min(current, slides.length - 1);
    renderStats();
    renderThumbs();
    renderJump();
    show(current);
    renderTickets();
  }

  function renderStats() {
    const mods = new Set(tickets.map((t) => t.module)).size;
    const unmatched = tickets.filter((t) => t.bone === cfg.fallback_category).length;
    $("#stats").innerHTML = `
      <div><dt>Tickets</dt><dd>${tickets.length}</dd></div>
      <div><dt>Modules</dt><dd>${mods}</dd></div>
      <div><dt>Slides</dt><dd>${slides.length}</dd></div>
      <div><dt>Not sorted onto a bone</dt><dd>${unmatched}</dd></div>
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
      (!q || [t.remarks, t.id, t.account, t.description].some((v) => v.toLowerCase().includes(q))));
    const opts = cfg.categories.map((c) => c.name);
    const rows = list.slice(0, MAX_TABLE_ROWS).map((t) => `
      <tr class="${overrides.has(t.idx) ? "changed" : ""}">
        <td>${esc(t.id)}</td><td>${esc(t.module)}</td><td>${esc(t.account)}</td>
        <td class="remark">${esc(t.remarks || "—")}</td><td>${esc(t.version)}</td>
        <td><span class="dot" style="background:${boneColor(t.bone)}"></span><select data-i="${t.idx}" aria-label="Bone for ticket ${esc(t.id)}">
          ${opts.map((o) => `<option${o === t.bone ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>
          ${overrides.has(t.idx) ? `<span class="tag">changed</span>` : ""}</td>
      </tr>`).join("");
    $("#tickets").innerHTML = `<thead><tr><th>Ticket ID</th><th>Module</th><th>Customer</th><th>RCA remarks</th><th>Version</th><th>Bone</th></tr></thead><tbody>${rows}</tbody>`;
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
      "Ticket ID": t.id, Modules: t.module, "Account Name (Ticket)": t.account, "RCA Remarks": t.remarks,
      "Product Version": t.version, "Ticket Description": t.description, Bone: t.bone,
      "How it was sorted": overrides.has(t.idx) ? "Changed by hand" : t.auto === cfg.fallback_category ? "No keyword matched" : "Keyword match",
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [{ wch: 11 }, { wch: 22 }, { wch: 22 }, { wch: 60 }, { wch: 14 }, { wch: 70 }, { wch: 22 }, { wch: 20 }];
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
  // Events
  // ---------------------------------------------------------------------------
  const dz = $("#dropzone");
  $("#fileInput").addEventListener("change", (e) => { handleFile(e.target.files[0]); e.target.value = ""; });
  $("#fileInput2").addEventListener("change", (e) => { handleFile(e.target.files[0]); e.target.value = ""; });
  ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, () => dz.classList.remove("over")));
  dz.addEventListener("drop", (e) => { e.preventDefault(); handleFile(e.dataTransfer.files[0]); });
  document.addEventListener("dragover", (e) => e.preventDefault());
  document.addEventListener("drop", (e) => { if (!dz.contains(e.target)) { e.preventDefault(); handleFile(e.dataTransfer.files[0]); } });

  // tabs
  const tabs = [["#tabSlides", "#panelSlides"], ["#tabTickets", "#panelTickets"]];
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

  renderChecklist();
  loadDetails();
})();
