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
  const shorten = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
  const pctTxt = (n, total) => { const v = total ? (n / total) * 100 : 0; return v > 0 && v < 1 ? "<1%" : Math.round(v) + "%"; };
  const num = (n) => n.toLocaleString("en-US");
  const insight = (paragraphs, x, y, w, h, align = "left") =>
    ({ t: "text", x, y, w, h, paragraphs, size: 15, font: "body", color: C.teal, paraSpace: 9, align });

  /**
   * all  = every ticket in the sheet (overview slides)
   * rcaT = tickets considered for RCA (fishbone + issue logs)
   */
  function buildDeck(all, stats, cfg, opts) {
    const has = stats.has;
    const slides = [];
    const T = stats.total;

    // 1. Title ----------------------------------------------------------------
    const period = opts.period || stats.period;
    const s1 = { name: "Title", bg: "title", els: [
      { t: "img", src: "tree", x: 7.0, y: 1.09, w: 5.35, h: 4.15 },
      title(cfg.deck_title, 1.0, 3.6, 5.3, 2.9, 36, "left", "top"),
    ] };
    if (period) {
      s1.els.push({ t: "text", x: 7.0, y: 5.55, w: 5.35, h: 0.5, text: period, size: 20, bold: true,
        font: "body", color: C.teal, caps: true, align: "center", valign: "middle" });
    }
    slides.push(s1);

    // 2. Tickets statistical overview -----------------------------------------
    const ov = [["Tickets considered for RCA", T]];
    if (has.status) ov.push(["Total No of Tickets Closed", stats.closed]);
    if (has.engg) ov.push(["Assigned to Engineering", stats.engg]);
    ov.push(["Issue Effects", stats.effects.length]);
    if (ov.length < 4) ov.push(["Modules", stats.modules.length]);
    const topEffect = stats.effects[0];
    slides.push({ name: "Tickets statistical overview", bg: "graphic", els: [
      title("Tickets Statistical Overview", 0.66, 0.75, 4.75, 2.0, 34),
      insight([
        `${num(T)} tickets with a root cause, across ${stats.modules.length} modules`,
        ...(has.status ? [`${num(stats.closed)} closed (${pctTxt(stats.closed, T)})`] : []),
        ...(has.engg ? [`${num(stats.engg)} needed the engineering team (${pctTxt(stats.engg, T)})`] : []),
        ...(topEffect ? [`Most common effect: “${shorten(topEffect.text, 70)}” (${num(topEffect.n)} tickets)`] : []),
      ], 0.66, 3.0, 4.75, 3.8),
      { t: "table", x: 5.91, y: 0.67, w: 7.27, colW: Array(ov.length).fill(7.27 / ov.length), rowH: [0.55, 0.45], size: 12,
        header: true, center: true, rows: [ov.map((o) => o[0]), ov.map((o) => num(o[1]))] },
      { t: "bar", dir: "h", x: 5.91, y: 2.0, w: 7.27, h: 5.2, labels: ov.map((o) => o[0]), values: ov.map((o) => o[1]),
        colors: [C.teal, C.red, C.orange, C.gold], labelPos: "outEnd", labelColor: C.ink },
    ] });

    // 3. Top 10 modules ---------------------------------------------------------
    const topMods = stats.modules.slice(0, cfg.top_modules);
    if (topMods.length) {
      const top3 = topMods.slice(0, 3).reduce((a, m) => a + m[1], 0);
      slides.push({ name: "Top 10 modules", bg: "graphic", els: [
        title(`Top ${topMods.length} Modules`, 0.66, 0.75, 4.75, 2.0, 40),
        insight([
          `${topMods[0][0]} reported the most tickets: ${num(topMods[0][1])} (${pctTxt(topMods[0][1], T)} of all tickets)`,
          ...(topMods.length >= 3 ? [`The top 3 modules account for ${pctTxt(top3, T)} of tickets`] : []),
        ], 0.66, 3.0, 4.75, 3.6),
        { t: "bar", dir: "h", x: 5.96, y: 0.8, w: 7.0, h: 5.9, labels: topMods.map((m) => m[0]),
          values: topMods.map((m) => m[1]), colors: BAR, labelPos: "inEnd", labelColor: C.white },
        { t: "text", x: 7.78, y: 6.75, w: 5.33, h: 0.4, text: "TICKET COUNT", size: 14, bold: true, font: "body",
          color: C.ink, align: "center" },
      ] });
    }

    // 4. Tickets assigned to Engg team (Engg Involved = Yes) ------------------
    if (has.engg) {
      const teams = stats.enggByTeam.filter(([t]) => t);
      let head, vals;
      if (teams.length) {
        head = [...teams.slice(0, 3).map((x) => x[0]), "Total"];
        vals = [...teams.slice(0, 3).map((x) => num(x[1])), num(stats.engg)];
      } else {
        head = ["Assigned to Engineering", "Share of all tickets", "Modules involved"];
        vals = [num(stats.engg), pctTxt(stats.engg, T), String(stats.enggByModule.length)];
      }
      const s4 = { name: "Tickets assigned to Engg team", bg: "engg", els: [
        title("Tickets assigned to Engg Team", 2.2, 0.74, 10.4, 0.9, 28, "center"),
        { t: "table", x: 3.25, y: 1.75, w: 6.79, colW: Array(head.length).fill(6.79 / head.length), rowH: [0.38, 0.38],
          size: 13, header: true, center: true, rows: [head, vals] },
      ] };
      let boxes = stats.enggByModule.slice();
      if (boxes.length > 8) {
        const rest = boxes.slice(7).reduce((a, b) => a + b[1], 0);
        boxes = [...boxes.slice(0, 7), [`Other modules (${stats.enggByModule.length - 7})`, rest]];
      }
      if (!boxes.length) {
        s4.els.push({ t: "text", x: 1.0, y: 3.4, w: 11.3, h: 0.6, text: "No tickets have Engg Involved = Yes in this sheet.",
          size: 16, font: "body", color: C.teal, align: "center", valign: "middle" });
      }
      const pos = [[0.75, 3.07], [3.5, 3.07], [6.25, 3.07], [9.0, 3.07], [2.08, 5.64], [4.83, 5.64], [7.58, 5.64], [10.33, 5.64]];
      boxes.forEach(([m, n], i) => {
        const [x, y] = pos[i];
        s4.els.push({ t: "rect", x, y, w: 2.33, h: 0.4, fill: C.white, line: "E4D6C8" });
        s4.els.push({ t: "text", x, y, w: 2.33, h: 0.4, text: m, size: m.length > 20 ? 9 : 11, bold: true, font: "body",
          color: C.teal, caps: true, align: "center", valign: "middle" });
        s4.els.push({ t: "rect", x, y: y + 0.56, w: 2.33, h: 0.47, fill: C.white, line: "E4D6C8" });
        s4.els.push({ t: "text", x, y: y + 0.56, w: 2.33, h: 0.47, text: num(n), size: 16, font: "body", color: C.ink,
          align: "center", valign: "middle" });
      });
      slides.push(s4);
    }

    // 5. Top 10 customers -------------------------------------------------------
    const cust = stats.customers.slice(0, cfg.top_customers);
    if (cust.length) {
      const rh = Math.min(0.47, 5.4 / (cust.length + 1));
      const tableEnd = 0.55 + rh * (cust.length + 1);
      slides.push({ name: "Top customers", bg: "categories", els: [
        title(`Top ${cust.length} Customers`, 0.33, 5.0, 4.5, 2.19, 34),
        { t: "table", x: 5.41, y: 0.55, w: 7.58, colW: [3.9, 1.84, 1.84], rowH: Array(cust.length + 1).fill(rh), size: 13,
          header: true, center: true,
          rows: [["Customer", "Total Tickets", "Share"], ...cust.map(([c, n]) => [c, num(n), pctTxt(n, T)])] },
        insight([`${cust[0][0]} reported the most tickets: ${num(cust[0][1])} (${pctTxt(cust[0][1], T)} of all tickets)`],
          5.41, tableEnd + 0.2, 7.58, 0.8),
      ] });
    }

    // 6. Version wise tickets (pie chart) ---------------------------------------
    let vers = stats.versions.slice();
    if (vers.length > cfg.top_versions) {
      const rest = vers.slice(cfg.top_versions).reduce((a, v) => a + v[1], 0);
      vers = [...vers.slice(0, cfg.top_versions), ["Others", rest]];
    }
    if (vers.length) {
      const vt = vers.reduce((a, v) => a + v[1], 0);
      const rh = Math.min(0.42, 4.6 / (vers.length + 1));
      const tableEnd = 0.55 + rh * (vers.length + 1);
      slides.push({ name: "Version wise tickets", bg: "categories", els: [
        title("Version Wise Tickets", 0.33, 5.0, 4.5, 2.19, 34),
        { t: "table", x: 5.4, y: 0.55, w: 4.0, colW: [1.8, 1.2, 1.0], rowH: Array(vers.length + 1).fill(rh), size: 12,
          header: true, center: true,
          rows: [["Version number", "Ticket Count", "Share"], ...vers.map(([v, n]) => [v, num(n), pctTxt(n, vt)])] },
        insight([`Most issues: version ${vers[0][0]} with ${num(vers[0][1])} tickets (${pctTxt(vers[0][1], vt)})`],
          5.4, tableEnd + 0.2, 4.0, 1.2),
        { t: "pie", x: 9.65, y: 0.45, w: 3.5, h: 6.7, labels: vers.map((v) => v[0]), values: vers.map((v) => v[1]), colors: BAR },
      ] });
    }

    // 7. Top 10 ticket types (bar graph) ----------------------------------------
    const types = has.type ? stats.types.slice(0, cfg.top_ticket_types) : [];
    if (types.length) {
      slides.push({ name: "Top ticket types", bg: "plain", els: [
        title(`Top ${types.length} Ticket Types`, 0.67, 0.25, 12.0, 1.03, 36, "center"),
        insight([`${types[0][0]} is the most common ticket type: ${num(types[0][1])} tickets (${pctTxt(types[0][1], T)})`],
          0.67, 1.2, 12.0, 0.45, "center"),
        { t: "bar", dir: "v", x: 0.6, y: 1.8, w: 12.1, h: 5.4, labels: types.map((x) => x[0]),
          values: types.map((x) => x[1]), colors: BAR, labelPos: "outEnd", labelColor: C.ink },
      ] });
    }

    // RCA section ---------------------------------------------------------------
    //   every module: ONE fishbone (factors on the bones, issue effects at the head),
    //   followed by its issue log (count, ref IDs, versions per issue)
    const others = [];
    for (const p of rcaPlan(all, cfg)) {
      if (p.small) { others.push(...RCA.issueGroups(p.tickets, cfg)); continue; }
      slides.push(fishboneSlide(p.module, p.tickets, cfg, p.effects));
      issueLogSlides(slides, p.module, RCA.issueGroups(p.tickets, cfg), cfg, false);
    }
    if (others.length) issueLogSlides(slides, "Other modules", others, cfg, true);
    return slides;
  }

  /** Which fishbones and logs each module gets (also used by the dashboard). */
  function rcaPlan(tickets, cfg) {
    const modules = [...new Set(tickets.map((t) => t.module))];
    if (cfg.module_order === "count") {
      const n = (m) => tickets.filter((t) => t.module === m).length;
      modules.sort((a, b) => n(b) - n(a));
    }
    return modules.map((m) => {
      const mt = tickets.filter((t) => t.module === m);
      const effects = RCA.effectGroups(mt);
      const small = mt.length < cfg.min_tickets_for_module_slides;
      const headEffects = small ? [] : effects.slice(0, cfg.max_effects_at_head);
      return { module: m, tickets: mt, effects, headEffects, small };
    });
  }

  // ---------------------------------------------------------------------------
  // Fishbone slide: issue effect at the head, consolidated factors on the bones
  // ---------------------------------------------------------------------------
  function fitText(lines, w, h) {
    for (const size of [11, 10, 9]) {
      const perLine = Math.max(8, Math.floor((w * 72) / (size * 0.52)));
      const n = lines.reduce((a, l) => a + Math.ceil(Math.max(1, l.length) / perLine), 0);
      if ((n * size * 1.22) / 72 + (lines.length * 3) / 72 + 0.1 <= h) return { size, lines };
    }
    const limit = Math.floor((w * 72) / (9 * 0.52)) * 2;
    return { size: 9, lines: lines.map((l) => shorten(l, limit)) };
  }

  function fishboneSlide(name, mt, cfg, effects) {
    const [RW, RH] = cfg.reference_image_size;
    const sx = W / RW, sy = H / RH;
    const [tx, ty, tw, th] = cfg.title_box;
    const [rx, ry, rw, rh] = cfg.recurrence_box;
    const upper = name.toUpperCase();
    const els = [
      title(name, tx * sx, ty * sy, tw * sx, th * sy, upper.length <= 22 ? 30 : 24, "center"),
      { t: "text", x: rx * sx, y: ry * sy, w: rw * sx, h: rh * sy, text: `Recurrence-${mt.length}`, size: 18,
        bold: true, font: "fish", color: C.fishRed, valign: "middle", nowrap: true },
    ];

    // Issue effects under the fish head: each effect once, most common first,
    // no background, bold black text
    const [ex, ey, ew, eh] = cfg.effect_box;
    const shown = effects.slice(0, cfg.max_effects_at_head);
    const eLines = shown.map((e) => shorten(e.text, 80));
    if (effects.length > shown.length) eLines.push(`+${effects.length - shown.length} more (see notes)`);
    const eSize = [16, 14, 13, 12, 11, 10].find((sz) => {
      const perLine = Math.floor((ew * sx * 72) / (sz * 0.56));
      const lines = eLines.reduce((a, l) => a + Math.ceil(l.length / perLine), 0);
      return (lines * sz * 1.25) / 72 + ((eLines.length - 1) * 5) / 72 + 0.12 <= eh * sy;
    }) || 9;
    els.push({ t: "text", x: ex * sx, y: ey * sy, w: ew * sx, h: eh * sy, paragraphs: eLines, size: eSize, bold: true,
      font: "fish", color: "000000", align: "center", valign: "top", paraSpace: 5 });

    const notes = [`${name} – Recurrence ${mt.length}`, "Issue effects:",
      ...effects.map((e) => `   - ${e.text} (${e.n} ticket${e.n === 1 ? "" : "s"})`), ""];
    for (const cat of cfg.categories) {
      const factors = RCA.boneFactors(mt.filter((t) => t.bone === cat.name));
      const lines = [];
      if (cat.show_versions) {
        const vers = RCA.countBy(mt, (t) => t.version).map((v) => v[0]);
        lines.push(...vers.slice(0, cfg.max_versions));
        if (vers.length) notes.push("Product versions: " + vers.join(", "));
      }
      // a repeated issue is shown once (its count is in the issue log)
      lines.push(...factors.slice(0, cfg.max_items_per_bone).map((f) => f.label + (cfg.show_factor_counts && f.n > 1 ? ` (×${f.n})` : "")));
      if (factors.length) { notes.push(cat.name + ":"); factors.forEach((f) => notes.push(`   - ${f.full}${f.n > 1 ? ` (${f.n} tickets)` : ""}`)); }
      if (!lines.length) continue;
      if (cat.label_on_image === false && cat.label) {
        els.push({ t: "text", x: cat.label[0] * sx, y: cat.label[1] * sy, w: 1.0, h: 0.3, text: cat.name, size: 12,
          bold: true, font: "fish", color: cat.color, nowrap: true });
      }
      const [bx, by, bw, bh] = cat.text_box;
      const fit = fitText(lines, bw * sx, bh * sy);
      const more = Math.max(0, factors.length - cfg.max_items_per_bone);
      els.push({ t: "text", x: bx * sx, y: by * sy, w: bw * sx, h: bh * sy, paragraphs: fit.lines, size: fit.size,
        font: "fish", color: "000000", paraSpace: 3, more: more ? `+${more} more in notes` : "" });
    }
    return { name: `${name} – fishbone`, bg: "fishbone", els, notes: notes.join("\n"), module: name };
  }

  // ---------------------------------------------------------------------------
  // Issue log: one per module (recurring factors first), split only when long
  // ---------------------------------------------------------------------------
  function rowHeight(g, withModule) {
    const cpl = withModule ? 44 : 52; // characters per line in the Factors / Effect columns
    const lines = Math.max(g.ids.split("\n").length, g.build.split("\n").length,
      Math.ceil(g.rca.length / cpl), Math.ceil(g.effect.length / cpl), withModule ? Math.ceil(g.module.length / 16) : 1);
    return Math.max(0.42, 0.2 * lines + 0.14);
  }

  function issueLogSlides(slides, module, groups, cfg, withModule) {
    if (!groups.length) return;
    const budget = cfg.issue_log_rows_height;
    const pages = [];
    let cur = [], used = 0;
    for (const g0 of groups) {
      const g = { ...g0, rca: shorten(g0.rca, 160), effect: shorten(g0.effect, 160) };
      const h = rowHeight(g, withModule);
      if (cur.length && used + h > budget) { pages.push(cur); cur = []; used = 0; }
      cur.push(g);
      used += h;
    }
    pages.push(cur);
    const head = withModule ? ["Module", "Count", "Ref ID", "Build No", "Factors", "Effect"] : ["Count", "Ref ID", "Build No", "Factors", "Effect"];
    const colW = withModule ? [1.9, 0.75, 1.1, 1.2, 3.66, 3.65] : [0.85, 1.25, 1.45, 4.35, 4.36];
    pages.forEach((page, pi) => {
      const notes = [`${module} – issue log`, ""];
      page.forEach((g) => notes.push(`${withModule ? g.module + ": " : ""}${g.n} ticket(s) [${g.ids.replace(/\n/g, ", ")}]: ${g.rca} → ${g.effect}`));
      slides.push({ name: `${module} – issue log${pi ? " (contd.)" : ""}`, bg: "timeline", module: withModule ? null : module,
        notes: notes.join("\n"), els: [
          title(`Issue log${pi ? " (contd.)" : ""}`, 2.2, 1.2, 10.4, 0.9, 28, "center"),
          { t: "rect", x: 0.55, y: 2.78, w: 12.26, h: 0.42, fill: C.red },
          { t: "text", x: 0.55, y: 2.78, w: 12.26, h: 0.42, text: module, size: 16, bold: true, font: "body",
            color: C.white, align: "center", valign: "middle" },
          { t: "table", x: 0.55, y: 3.3, w: 12.26, colW, size: withModule ? 10 : 11, header: true,
            centerCols: withModule ? [1, 2, 3] : [0, 1, 2], rowH: [0.36, ...page.map((g) => rowHeight(g, withModule))],
            rows: [head, ...page.map((g) => [...(withModule ? [g.module] : []), String(g.n), g.ids, g.build, g.rca, g.effect])] },
        ] });
    });
  }

  Object.assign(RCA, { buildDeck, rcaPlan, SLIDE_W: W, SLIDE_H: H, COLORS: C, FONTS: FONT, BAR_COLORS: BAR });
})(window.RCA);
