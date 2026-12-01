/*
 * Two renderers for the same slide model:
 *   RCA.renderSlideHTML(slide, images)  -> DOM element for the page viewer
 *   RCA.buildPptxBlob(slides, images)   -> PowerPoint file (Blob)
 */
window.RCA = window.RCA || {};
(function (RCA) {
  "use strict";

  const IN = 7.5; // 1 inch = 7.5% of slide width (13.333 in) → cqw units
  const u = (v) => (v * IN).toFixed(3) + "cqw";
  const pt = (p) => ((p / 72) * IN).toFixed(3) + "cqw";
  // single quotes only: these go inside style="..." attributes
  const FONT_CSS = {
    head: "'Bookman Old Style', 'Bookman', Georgia, serif",
    body: "Corbel, 'Segoe UI', system-ui, sans-serif",
    fish: "'Segoe UI', system-ui, sans-serif",
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const box = (e) => `left:${u(e.x)};top:${u(e.y)};width:${u(e.w)};height:${u(e.h)};`;

  // ---------------------------------------------------------------------------
  // HTML
  // ---------------------------------------------------------------------------
  function renderSlideHTML(slide, images) {
    const root = document.createElement("div");
    root.className = "slide";
    let html = `<img class="bg" src="${images[slide.bg]}" alt="">`;
    for (const e of slide.els) html += elementHTML(e, images);
    root.innerHTML = html;
    return root;
  }

  function elementHTML(e, images) {
    switch (e.t) {
      case "img":
        return `<img class="el" src="${images[e.src]}" alt="" style="${box(e)}">`;
      case "rect":
        return `<div class="el" style="${box(e)}background:#${e.fill};${e.line ? `border:${pt(0.75)} solid #${e.line};` : ""}"></div>`;
      case "text":
        return textHTML(e);
      case "table":
        return tableHTML(e);
      case "bar":
        return `<svg class="el" style="${box(e)}" viewBox="0 0 ${e.w * 100} ${e.h * 100}" aria-hidden="true">${e.dir === "v" ? vbarSVG(e) : hbarSVG(e)}</svg>`;
      case "doughnut":
      case "pie":
        return `<svg class="el" style="${box(e)}" viewBox="0 0 ${e.w * 100} ${e.h * 100}" aria-hidden="true">${doughnutSVG(e)}</svg>`;
      default:
        return "";
    }
  }

  function textHTML(e) {
    const just = { top: "flex-start", middle: "center", bottom: "flex-end" }[e.valign || "top"];
    const style = `${box(e)}justify-content:${just};text-align:${e.align || "left"};font-family:${FONT_CSS[e.font || "body"]};` +
      `font-size:${pt(e.size)};color:#${e.color};font-weight:${e.bold ? 700 : 400};` +
      `${e.caps ? "text-transform:uppercase;" : ""}${e.spacing ? `letter-spacing:${pt(e.spacing)};` : ""}` +
      `line-height:${e.lineSpacing ? (1.2 * e.lineSpacing).toFixed(2) : 1.2};${e.nowrap ? "white-space:nowrap;" : ""}` +
      `padding:${pt(3.6)} ${pt(7.2)};`;
    const paras = e.paragraphs || [e.text];
    let inner = paras.map((p) => `<p style="margin:0 0 ${pt(e.paraSpace || 0)}">${esc(p)}</p>`).join("");
    if (e.more) inner += `<p class="more" style="font-size:${pt(8)}">${esc(e.more)}</p>`;
    return `<div class="el text" style="${style}">${inner}</div>`;
  }

  function tableHTML(e) {
    const C = RCA.COLORS;
    const cols = e.colW.map((w) => `<col style="width:${((w / e.w) * 100).toFixed(3)}%">`).join("");
    const rows = e.rows.map((row, r) => {
      const head = e.header && r === 0;
      const fill = head ? C.red : r % 2 ? C.rowA : C.rowB;
      const cells = row.map((cell, c) => {
        const center = head || e.center || (e.centerCols || []).includes(c);
        return `<td style="background:#${fill};color:#${head ? "FFFFFF" : C.ink};font-weight:${head ? 700 : 400};text-align:${center ? "center" : "left"}">${esc(cell).replace(/\n/g, "<br>")}</td>`;
      }).join("");
      return `<tr style="height:${u(e.rowH[r] || 0.36)}">${cells}</tr>`;
    }).join("");
    return `<table class="el table" style="left:${u(e.x)};top:${u(e.y)};width:${u(e.w)};font-size:${pt(e.size)}"><colgroup>${cols}</colgroup>${rows}</table>`;
  }

  const svgText = (x, y, s, size, attrs = "") =>
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${((size / 72) * 100).toFixed(1)}" font-family='Corbel, "Segoe UI", sans-serif' ${attrs}>${esc(s)}</text>`;

  function hbarSVG(e) {
    const n = e.labels.length;
    if (!n) return "";
    const longest = Math.max(...e.labels.map((l) => l.length));
    const labelW = Math.min(e.w * 0.42, (longest * 11 * 0.5) / 72 + 0.2);
    const valW = e.labelPos === "outEnd" ? 0.7 : 0.15;
    const area = e.w - labelW - valW;
    const band = e.h / n, bh = band * 0.66, max = Math.max(...e.values, 1);
    let out = `<line x1="${labelW * 100}" y1="0" x2="${labelW * 100}" y2="${e.h * 100}" stroke="#B7C3CC" stroke-width="1.5"/>`;
    e.labels.forEach((lab, i) => {
      const v = e.values[i], y = i * band + (band - bh) / 2, len = (v / max) * area;
      const color = e.colors[i % e.colors.length];
      out += `<rect x="${labelW * 100}" y="${y * 100}" width="${Math.max(len * 100, 1)}" height="${bh * 100}" fill="#${color}"/>`;
      out += svgText(labelW * 100 - 10, (y + bh / 2) * 100, lab, 11, `text-anchor="end" dominant-baseline="central" fill="#262626"`);
      const inside = e.labelPos === "inEnd" && len > 0.45;
      out += svgText((labelW + len) * 100 + (inside ? -8 : 8), (y + bh / 2) * 100, v.toLocaleString("en-US"), 12,
        `text-anchor="${inside ? "end" : "start"}" dominant-baseline="central" font-weight="700" fill="#${inside ? "FFFFFF" : "262626"}"`);
    });
    return out;
  }

  function vbarSVG(e) {
    const n = e.labels.length;
    if (!n) return "";
    const labelH = 1.7, topPad = 0.35;
    const area = e.h - labelH - topPad;
    const band = e.w / n, bw = band * 0.6, max = Math.max(...e.values, 1);
    const base = (e.h - labelH) * 100;
    let out = `<line x1="0" y1="${base}" x2="${e.w * 100}" y2="${base}" stroke="#B7C3CC" stroke-width="1.5"/>`;
    e.labels.forEach((lab, i) => {
      const v = e.values[i], x = i * band + (band - bw) / 2, len = (v / max) * area;
      out += `<rect x="${x * 100}" y="${base - len * 100}" width="${bw * 100}" height="${Math.max(len * 100, 1)}" fill="#${e.colors[i % e.colors.length]}"/>`;
      out += svgText((x + bw / 2) * 100, base - len * 100 - 10, v.toLocaleString("en-US"), 12, `text-anchor="middle" font-weight="700" fill="#262626"`);
      const cx = (x + bw / 2) * 100, cy = base + 18;
      const short = lab.length > 30 ? lab.slice(0, 29) + "…" : lab;
      out += svgText(cx, cy, short, 11, `text-anchor="end" dominant-baseline="hanging" fill="#262626" transform="rotate(-35 ${cx} ${cy})"`);
    });
    return out;
  }

  function doughnutSVG(e) {
    const n = e.labels.length, total = e.values.reduce((a, b) => a + b, 0) || 1;
    const perRow = 2, rowH = 0.3;
    const legendH = Math.ceil(n / perRow) * rowH + 0.15;
    const cx = e.w / 2, cy = (e.h - legendH) / 2;
    const r = (Math.min(e.w, e.h - legendH) / 2) * 0.92, ri = e.t === "pie" ? 0 : r * 0.55;
    let a0 = -Math.PI / 2, out = "";
    const pt2 = (rad, a) => [(cx + rad * Math.cos(a)) * 100, (cy + rad * Math.sin(a)) * 100];
    e.values.forEach((v, i) => {
      const frac = v / total, a1 = a0 + frac * 2 * Math.PI, large = frac > 0.5 ? 1 : 0;
      const color = e.colors[i % e.colors.length];
      if (frac >= 0.9999) {
        out += `<circle cx="${cx * 100}" cy="${cy * 100}" r="${((r + ri) / 2) * 100}" fill="none" stroke="#${color}" stroke-width="${(r - ri) * 100}"/>`;
      } else if (!ri) {
        const [x1, y1] = pt2(r, a0), [x2, y2] = pt2(r, a1);
        out += `<path d="M${cx * 100} ${cy * 100} L${x1} ${y1} A${r * 100} ${r * 100} 0 ${large} 1 ${x2} ${y2}Z" fill="#${color}" stroke="#fff" stroke-width="2"/>`;
      } else {
        const [x1, y1] = pt2(r, a0), [x2, y2] = pt2(r, a1), [x3, y3] = pt2(ri, a1), [x4, y4] = pt2(ri, a0);
        out += `<path d="M${x1} ${y1} A${r * 100} ${r * 100} 0 ${large} 1 ${x2} ${y2} L${x3} ${y3} A${ri * 100} ${ri * 100} 0 ${large} 0 ${x4} ${y4}Z" fill="#${color}" stroke="#fff" stroke-width="2"/>`;
      }
      if (frac > 0.04) {
        const [lx, ly] = pt2(ri ? (r + ri) / 2 : r * 0.66, (a0 + a1) / 2);
        out += svgText(lx, ly, String(v), 11, `text-anchor="middle" dominant-baseline="central" font-weight="700" fill="#fff"`);
      }
      a0 = a1;
    });
    const ly0 = e.h - legendH + 0.15, colW = e.w / perRow;
    e.labels.forEach((lab, i) => {
      const x = (i % perRow) * colW + 0.25, y = ly0 + Math.floor(i / perRow) * rowH;
      out += `<rect x="${x * 100}" y="${y * 100}" width="12" height="12" fill="#${e.colors[i % e.colors.length]}"/>`;
      out += svgText(x * 100 + 18, y * 100 + 6, lab, 10.5, `dominant-baseline="central" fill="#262626"`);
    });
    return out;
  }

  // ---------------------------------------------------------------------------
  // PowerPoint (PptxGenJS)
  // ---------------------------------------------------------------------------
  async function buildPptxBlob(slides, images, meta = {}) {
    const F = RCA.FONTS, C = RCA.COLORS;
    const pptx = new PptxGenJS();
    pptx.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
    pptx.title = meta.title || "RCA";

    for (const s of slides) {
      const sl = pptx.addSlide();
      sl.background = { data: images[s.bg] };
      for (const e of s.els) {
        if (e.t === "img") {
          sl.addImage({ data: images[e.src], x: e.x, y: e.y, w: e.w, h: e.h });
        } else if (e.t === "rect") {
          sl.addShape(pptx.ShapeType.rect, { x: e.x, y: e.y, w: e.w, h: e.h, fill: { color: e.fill },
            line: e.line ? { color: e.line, width: 0.75 } : { type: "none" } });
        } else if (e.t === "text") {
          const opts = { x: e.x, y: e.y, w: e.w, h: e.h, fontFace: F[e.font || "body"], fontSize: e.size, bold: !!e.bold,
            color: e.color, align: e.align || "left", valign: e.valign || "top", margin: [3.6, 7.2, 3.6, 7.2],
            wrap: !e.nowrap, isTextBox: true };
          if (e.spacing) opts.charSpacing = e.spacing;
          if (e.lineSpacing) opts.lineSpacingMultiple = e.lineSpacing;
          const up = (t) => (e.caps ? t.toUpperCase() : t);
          if (e.paragraphs) {
            const runs = e.paragraphs.map((p, i) => ({ text: up(p),
              options: { breakLine: i < e.paragraphs.length - 1 || !!e.more, paraSpaceAfter: e.paraSpace || 0 } }));
            if (e.more) runs.push({ text: e.more, options: { fontSize: 8, italic: true, color: C.grey } });
            sl.addText(runs, opts);
          } else {
            sl.addText(up(e.text), opts);
          }
        } else if (e.t === "table") {
          const rows = e.rows.map((row, r) => row.map((cell, c) => {
            const head = e.header && r === 0;
            const center = head || e.center || (e.centerCols || []).includes(c);
            return { text: cell, options: { fill: { color: head ? C.red : r % 2 ? C.rowA : C.rowB },
              color: head ? "FFFFFF" : C.ink, bold: head, align: center ? "center" : "left", valign: "middle" } };
          }));
          sl.addTable(rows, { x: e.x, y: e.y, w: e.w, colW: e.colW, rowH: e.rowH, fontFace: F.body, fontSize: e.size,
            border: { type: "solid", pt: 1, color: "FFFFFF" }, margin: [0.04, 0.08, 0.04, 0.08], autoPage: false });
        } else if (e.t === "bar") {
          // one series per category, fully overlapped: gives each bar its own colour
          const data = e.labels.map((lab, i) => ({ name: lab, labels: e.labels,
            values: e.values.map((v, j) => (j === i ? v : 0)) }));
          sl.addChart(pptx.ChartType.bar, data, {
            x: e.x, y: e.y, w: e.w, h: e.h, barDir: e.dir === "v" ? "col" : "bar", barGrouping: "clustered",
            barOverlapPct: 100, barGapWidthPct: 50, chartColors: e.labels.map((_, i) => e.colors[i % e.colors.length]),
            catAxisOrientation: e.dir === "v" ? "minMax" : "maxMin", valAxisHidden: true,
            valGridLine: { style: "none" }, catGridLine: { style: "none" }, catAxisLineShow: true,
            catAxisLabelFontSize: 11, catAxisLabelFontFace: F.body, catAxisLabelColor: C.ink,
            catAxisLabelRotate: e.dir === "v" ? -35 : 0, showLegend: false, showValue: true,
            dataLabelFormatCode: "#,##0;;;", dataLabelPosition: e.labelPos === "inEnd" ? "inEnd" : "outEnd",
            dataLabelColor: e.labelColor || C.ink, dataLabelFontBold: true, dataLabelFontSize: 12, dataLabelFontFace: F.body,
          });
        } else if (e.t === "pie") {
          sl.addChart(pptx.ChartType.pie, [{ name: "Tickets", labels: e.labels, values: e.values }], {
            x: e.x, y: e.y, w: e.w, h: e.h, chartColors: e.labels.map((_, i) => e.colors[i % e.colors.length]),
            showLegend: true, legendPos: "b", legendFontSize: 11, legendFontFace: F.body, showValue: true,
            showPercent: false, dataLabelColor: "262626", dataLabelFontBold: true, dataLabelFontSize: 11,
            dataLabelPosition: "bestFit", showLeaderLines: true, firstSliceAng: 0,
          });
        } else if (e.t === "doughnut") {
          sl.addChart(pptx.ChartType.doughnut, [{ name: "Tickets", labels: e.labels, values: e.values }], {
            x: e.x, y: e.y, w: e.w, h: e.h, holeSize: 55, chartColors: e.labels.map((_, i) => e.colors[i % e.colors.length]),
            showLegend: true, legendPos: "b", legendFontSize: 11, legendFontFace: F.body, showValue: true,
            showPercent: false, dataLabelColor: "FFFFFF", dataLabelFontBold: true, dataLabelFontSize: 11, firstSliceAng: 0,
          });
        }
      }
      if (s.notes) sl.addNotes(s.notes);
    }
    return cleanZip(await pptx.write({ outputType: "arraybuffer" }));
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

  /** Chart as a stand-alone SVG string (used by the dashboard). w/h are in inches → aspect ratio. */
  function chartSVG(e) {
    const body = e.t === "bar" ? (e.dir === "v" ? vbarSVG(e) : hbarSVG(e)) : doughnutSVG(e);
    return `<svg class="chart" viewBox="0 0 ${e.w * 100} ${e.h * 100}" role="img" aria-label="${esc(e.label || "Chart")}">${body}</svg>`;
  }

  Object.assign(RCA, { renderSlideHTML, buildPptxBlob, chartSVG });
})(window.RCA);
