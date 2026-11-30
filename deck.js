/*
 * Builds the slide model: a list of slides, each a list of elements positioned
 * in inches on a 13.333 x 7.5 in slide. The page preview (render.js → HTML) and
 * the PowerPoint download (render.js → PptxGenJS) both draw from this model,
 * so what people see on the page is what they download.
 */
window.RCA = window.RCA || {};
(function (RCA) {
  "use strict";

  const W = 13.333, H = 7.5;
  const C = {
    red: "D73A2C", teal: "244655", cream: "FEF8F2", orange: "DD923B", gold: "D8AD63",
    ink: "262626", white: "FFFFFF", rowA: "F1CDC9", rowB: "F8E6E4", fishRed: "C00000", grey: "595959",
  };
  const BAR = ["3B82F6", "7C5CBF", "2EC4B6", "F59E0B", "EF4444", "22C55E", "F97316", "A855F7", "06B6D4", "EAB308",
    "EC4899", "64748B"];
  const FONT = { head: "Bookman Old Style", body: "Corbel", fish: "Segoe UI" };

  // Template title: Bookman, red, capitals, slightly spaced
  const title = (text, x, y, w, h, size, align = "left", valign = "middle") =>
    ({ t: "text", x, y, w, h, text, size, font: "head", color: C.red, caps: true, spacing: 1, lineSpacing: 0.85, align, valign });

  // ---------------------------------------------------------------------------
  function buildDeck(tickets, cfg, opts) {
    const slides = [];
    const modules = [...new Set(tickets.map((t) => t.module))];
    const countBy = RCA.countBy;

    // 1. Title ----------------------------------------------------------------
    const s1 = { name: "Title", bg: "title", els: [
      { t: "img", src: "tree", x: 7.0, y: 1.09, w: 5.35, h: 4.15 },
      title(cfg.deck_title, 1.0, 3.6, 5.3, 2.9, 36, "left", "top"),
    ] };
    if (opts.period) {
      s1.els.push({ t: "text", x: 7.0, y: 5.55, w: 5.35, h: 0.5, text: opts.period, size: 20, bold: true,
        font: "body", color: C.teal, caps: true, align: "center", valign: "middle" });
    }
    slides.push(s1);

    // 2. Tickets statistical overview -----------------------------------------
    const f = opts.figures || {};
    const manual = [["Total No of Tickets Handled", f.handled], ["Total No of Tickets Closed", f.closed],
      ["Assigned to Engineering", f.assigned]].filter(([, v]) => v !== "" && v != null && !isNaN(+v));
    const s2 = { name: "Tickets statistical overview", bg: "graphic", els: [
      title("Tickets Statistical Overview", 0.66, 2.09, 4.75, 2.08, 34)] };
    let stats, chartLabels, chartValues, chartColors, chartCaption = "";
    if (manual.length) {
      stats = [...manual.map(([k, v]) => [k, +v]), ["Tickets considered for RCA", tickets.length]];
      chartLabels = stats.map((s) => s[0]);
      chartValues = stats.map((s) => s[1]);
      chartColors = [C.teal, C.red, C.orange, C.gold].slice(-stats.length);
    } else {
      stats = [["Tickets considered for RCA", tickets.length], ["Modules", modules.length],
        ["Customers", new Set(tickets.map((t) => t.account).filter(Boolean)).size],
        ["Product Versions", new Set(tickets.map((t) => t.version).filter(Boolean)).size]];
      const byBone = cfg.categories.map((c) => [c.name, tickets.filter((t) => t.bone === c.name).length, c.color])
        .filter((b) => b[1] > 0).sort((a, b) => b[1] - a[1]);
      chartLabels = byBone.map((b) => b[0]);
      chartValues = byBone.map((b) => b[1]);
      chartColors = byBone.map((b) => b[2]);
      chartCaption = "Tickets by root-cause category";
    }
    s2.els.push({ t: "table", x: 5.91, y: 0.67, w: 7.27, colW: Array(stats.length).fill(7.27 / stats.length),
      rowH: [0.55, 0.45], size: 12, header: true, center: true,
      rows: [stats.map((s) => s[0]), stats.map((s) => s[1].toLocaleString("en-US"))] });
    if (chartCaption) {
      s2.els.push({ t: "text", x: 5.91, y: 1.95, w: 7.27, h: 0.35, text: chartCaption, size: 13, bold: true,
        font: "body", color: C.ink, align: "center" });
    }
    s2.els.push({ t: "bar", dir: "h", x: 5.91, y: chartCaption ? 2.3 : 2.0, w: 7.27, h: chartCaption ? 4.9 : 5.2,
      labels: chartLabels, values: chartValues, colors: chartColors, labelPos: "outEnd", labelColor: C.ink });
    slides.push(s2);

    // 3. Top 10 modules ---------------------------------------------------------
    const topMods = countBy(tickets, (t) => t.module).slice(0, 10);
    slides.push({ name: "Top 10 modules", bg: "graphic", els: [
      title(`Top ${topMods.length} Modules`, 0.66, 2.09, 4.75, 2.08, 40),
      { t: "bar", dir: "h", x: 5.96, y: 0.8, w: 7.0, h: 5.9, labels: topMods.map((m) => m[0]),
        values: topMods.map((m) => m[1]), colors: BAR, labelPos: "inEnd", labelColor: C.white },
      { t: "text", x: 7.78, y: 6.75, w: 5.33, h: 0.4, text: "TICKET COUNT", size: 14, bold: true, font: "body",
        color: C.ink, align: "center" },
    ] });

    // 4. Tickets assigned to Engg team (needs an "Assigned Team" column) --------
    const teamTickets = tickets.filter((t) => t.team && !RCA.isNA(t.team, cfg));
    if (teamTickets.length) {
      const teams = countBy(teamTickets, (t) => t.team).slice(0, 3);
      const head = [...teams.map((x) => x[0]), "Total"];
      const vals = [...teams.map((x) => String(x[1])), String(teamTickets.length)];
      const s4 = { name: "Tickets assigned to Engg team", bg: "engg", els: [
        title("Tickets assigned to Engg Team", 2.2, 0.74, 10.4, 0.9, 28, "center"),
        { t: "table", x: 3.25, y: 1.75, w: 6.79, colW: Array(head.length).fill(6.79 / head.length), rowH: [0.38, 0.38],
          size: 13, header: true, center: true, rows: [head, vals] },
      ] };
      const pos = [[0.75, 3.07], [3.5, 3.07], [6.25, 3.07], [9.0, 3.07], [2.08, 5.64], [4.83, 5.64], [7.58, 5.64], [10.33, 5.64]];
      countBy(teamTickets, (t) => t.module).slice(0, 8).forEach(([m, n], i) => {
        const [x, y] = pos[i];
        s4.els.push({ t: "rect", x, y, w: 2.33, h: 0.4, fill: C.white, line: "E4D6C8" });
        s4.els.push({ t: "text", x, y, w: 2.33, h: 0.4, text: m, size: 11, bold: true, font: "body", color: C.teal,
          caps: true, align: "center", valign: "middle" });
        s4.els.push({ t: "rect", x, y: y + 0.56, w: 2.33, h: 0.47, fill: C.white, line: "E4D6C8" });
        s4.els.push({ t: "text", x, y: y + 0.56, w: 2.33, h: 0.47, text: String(n), size: 16, font: "body", color: C.ink,
          align: "center", valign: "middle" });
      });
      slides.push(s4);
    }

    // 5. Top customers ---------------------------------------------------------
    const cust = countBy(tickets, (t) => t.account).slice(0, cfg.top_customers);
    if (cust.length) {
      const rh = Math.min(0.47, 6.6 / (cust.length + 1));
      slides.push({ name: "Top customers", bg: "categories", els: [
        title(`Top ${cust.length} Customers`, 0.33, 5.0, 4.5, 2.19, 34),
        { t: "table", x: 5.41, y: 0.55, w: 7.58, colW: [4.4, 3.18], rowH: Array(cust.length + 1).fill(rh), size: 13,
          header: true, center: true, rows: [["Customer", "Total Tickets"], ...cust.map(([c, n]) => [c, String(n)])] },
      ] });
    }

    // 6. Version wise tickets ---------------------------------------------------
    let vers = countBy(tickets, (t) => t.version);
    if (vers.length > cfg.top_versions) {
      const rest = vers.slice(cfg.top_versions).reduce((a, v) => a + v[1], 0);
      vers = [...vers.slice(0, cfg.top_versions), ["Others", rest]];
    }
    if (vers.length) {
      const rh = Math.min(0.42, 5.0 / (vers.length + 1));
      slides.push({ name: "Version wise tickets", bg: "categories", els: [
        title("Version Wise Tickets", 0.33, 5.0, 4.5, 2.19, 34),
        { t: "table", x: 5.6, y: 0.55, w: 3.6, colW: [2.0, 1.6], rowH: Array(vers.length + 1).fill(rh), size: 13,
          header: true, center: true, rows: [["Version number", "Ticket Count"], ...vers.map(([v, n]) => [v, String(n)])] },
        { t: "doughnut", x: 9.35, y: 0.45, w: 3.8, h: 6.6, labels: vers.map((v) => v[0]), values: vers.map((v) => v[1]), colors: BAR },
      ] });
    }

    // 7. Top 10 ticket types (needs a "Ticket Type" column) ---------------------
    const types = countBy(tickets, (t) => t.type).slice(0, cfg.top_ticket_types);
    if (types.length) {
      slides.push({ name: "Top ticket types", bg: "plain", els: [
        title(`Top ${types.length} Ticket Types`, 0.67, 0.25, 12.0, 1.03, 36, "center"),
        { t: "bar", dir: "v", x: 0.6, y: 1.45, w: 12.1, h: 5.65, labels: types.map((x) => x[0]),
          values: types.map((x) => x[1]), colors: BAR, labelPos: "outEnd", labelColor: C.ink },
      ] });
    }

    // 8+. Per module: fishbone, repeated issue log, unique issue log -------------
    for (const m of modules) {
      const mt = tickets.filter((t) => t.module === m);
      slides.push(fishboneSlide(m, mt, cfg));
      const groups = RCA.issueGroups(mt, cfg);
      const repeated = groups.filter((g) => g.n > 1).sort((a, b) => b.n - a.n);
      const unique = groups.filter((g) => g.n === 1);
      issueLogSlides(slides, m, "Repeated", repeated, cfg);
      issueLogSlides(slides, m, "Unique", unique, cfg);
    }
    return slides;
  }

  // ---------------------------------------------------------------------------
  // Fishbone slide (positions come from config.js, in pixels of the image)
  // ---------------------------------------------------------------------------
  function fitText(lines, w, h) {
    for (const size of [11, 10, 9]) {
      const perLine = Math.max(8, Math.floor((w * 72) / (size * 0.52)));
      const n = lines.reduce((a, l) => a + Math.ceil(Math.max(1, l.length) / perLine), 0);
      if ((n * size * 1.22) / 72 + (lines.length * 3) / 72 + 0.1 <= h) return { size, lines };
    }
    const limit = Math.floor((w * 72) / (9 * 0.52)) * 3;
    return { size: 9, lines: lines.map((l) => (l.length > limit ? l.slice(0, limit - 1).trimEnd() + "…" : l)) };
  }

  function fishboneSlide(name, mt, cfg) {
    const [RW, RH] = cfg.reference_image_size;
    const sx = W / RW, sy = H / RH;
    const upper = name.toUpperCase();
    const [tx, ty, tw, th] = cfg.title_box;
    const [rx, ry, rw, rh] = cfg.recurrence_box;
    const els = [
      { t: "text", x: tx * sx, y: ty * sy, w: tw * sx, h: th * sy, text: upper, size: upper.length <= 24 ? 36 : 28,
        bold: true, font: "fish", color: C.fishRed, align: "center", valign: "middle", nowrap: true },
      { t: "text", x: rx * sx, y: ry * sy, w: rw * sx, h: rh * sy, text: `Recurrence-${mt.length}`, size: 18,
        bold: true, font: "fish", color: C.fishRed, valign: "middle", nowrap: true },
    ];
    const notes = [`${name} – Recurrence ${mt.length}`, ""];
    for (const cat of cfg.categories) {
      const remarks = RCA.boneRemarks(mt.filter((t) => t.bone === cat.name), cfg);
      const lines = [];
      if (cat.show_versions) {
        const vers = [...new Set(mt.map((t) => t.version).filter(Boolean))];
        lines.push(...vers.slice(0, cfg.max_versions));
        if (vers.length) notes.push("Product versions: " + vers.join(", "));
      }
      lines.push(...remarks.slice(0, cfg.max_items_per_bone));
      if (remarks.length) { notes.push(cat.name + ":"); remarks.forEach((r) => notes.push("   - " + r)); }
      if (!lines.length) continue;
      if (cat.label_on_image === false && cat.label) {
        els.push({ t: "text", x: cat.label[0] * sx, y: cat.label[1] * sy, w: 1.0, h: 0.3, text: cat.name, size: 12,
          bold: true, font: "fish", color: cat.color, nowrap: true });
      }
      const [bx, by, bw, bh] = cat.text_box;
      const fit = fitText(lines, bw * sx, bh * sy);
      const more = Math.max(0, remarks.length - cfg.max_items_per_bone);
      els.push({ t: "text", x: bx * sx, y: by * sy, w: bw * sx, h: bh * sy, paragraphs: fit.lines, size: fit.size,
        font: "fish", color: "000000", paraSpace: 3,
        more: more ? `+${more} more in notes` : "" });
    }
    return { name: `${name} – fishbone`, bg: "fishbone", els, notes: notes.join("\n"), module: name };
  }

  // ---------------------------------------------------------------------------
  // Repeated / Unique issue logs (split over several slides when long)
  // ---------------------------------------------------------------------------
  function rowHeight(g) {
    const lines = Math.max(g.ids.split("\n").length, g.build.split("\n").length,
      Math.ceil(g.rca.length / 52), Math.ceil(g.effect.length / 52));
    return Math.max(0.42, 0.2 * lines + 0.14);
  }

  const shorten = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

  function issueLogSlides(slides, module, kind, groups, cfg) {
    if (!groups.length) return;
    const budget = cfg.issue_log_rows_height;
    const pages = [];
    let cur = [], used = 0;
    for (const g0 of groups) {
      const g = { ...g0, effect: shorten(g0.effect, 170) };
      const h = rowHeight(g);
      if (cur.length && used + h > budget) { pages.push(cur); cur = []; used = 0; }
      cur.push(g);
      used += h;
    }
    pages.push(cur);
    pages.forEach((page, pi) => {
      const notes = [`${module} – ${kind.toLowerCase()} issues`, ""];
      page.forEach((g) => notes.push(`${g.n} ticket(s) [${g.ids.replace(/\n/g, ", ")}]: ${g.rca} → ${g.effect}`));
      slides.push({ name: `${module} – ${kind.toLowerCase()} issues${pi ? " (contd.)" : ""}`, bg: "timeline", module,
        notes: notes.join("\n"), els: [
          title(`${kind} Issue log${pi ? " (contd.)" : ""}`, 2.2, 1.2, 10.4, 0.9, 28, "center"),
          { t: "rect", x: 0.55, y: 2.78, w: 12.26, h: 0.42, fill: C.red },
          { t: "text", x: 0.55, y: 2.78, w: 12.26, h: 0.42, text: module, size: 16, bold: true, font: "body",
            color: C.white, align: "center", valign: "middle" },
          { t: "table", x: 0.55, y: 3.3, w: 12.26, colW: [0.85, 1.25, 1.45, 4.35, 4.36], size: 11, header: true,
            centerCols: [0, 1, 2], rowH: [0.36, ...page.map(rowHeight)],
            rows: [["Count", "Ref ID", "Build No", "RCA", "Effect"], ...page.map((g) => [String(g.n), g.ids, g.build, g.rca, g.effect])] },
        ] });
    });
  }

  Object.assign(RCA, { buildDeck, SLIDE_W: W, SLIDE_H: H, COLORS: C, FONTS: FONT });
})(window.RCA);
