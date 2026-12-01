# RCA Report Builder

Upload the ticket Excel and get the complete RCA presentation, plus a dashboard on the page.

## Rules

* **The file is accepted only if it has all 7 headers** (capitals, spaces and brackets are ignored):
  Ticket ID · Ticket Description · Modules · RCA Remarks · Product Version · Account Name (Ticket) · **Issue Effect**.
  If any are missing, the page names them and builds nothing.
* **Tickets whose RCA Remarks is N/A** (also NA, n/a, Not Applicable, or empty) **are ignored completely**:
  they appear in no figure and on no slide. The page says how many were ignored.
* **Consolidated fishbones** (keeps the deck short and easy to present):
  * Similar issue effects are merged ("Capture save issue" = "Capture file not saved" = "Unable to save the capture").
  * A fishbone is made only for an effect that **recurs** (2+ tickets), at most 2 per module.
  * The **issue effect is written under the fish head** in bold black, with no background.
  * The bones show **short consolidated factors** from the RCA Remarks, e.g. "Settings corrupted (×8)",
    "ELMS down (×6)". Full remarks are in the speaker notes.
  * Each module gets **one issue log** (Count · Ref ID · Build No · Factors · Effect), recurring factors first.
  * Modules with a single ticket share one **"Other modules"** issue log at the end.
  * All limits are in `config.js` (`min_tickets_per_fishbone`, `max_fishbones_per_module`,
    `min_tickets_for_module_slides`, `max_items_per_bone`).

## Slides

| Slide | Content |
|---|---|
| Title | Reporting period (from Created Time if present, or typed on the page) |
| Tickets Statistical Overview | Tickets considered for RCA, issue effects, modules (+ Closed / Assigned to Engineering when those columns exist) |
| Top 10 Modules | Tickets per module, top module named |
| Tickets assigned to Engg Team | Only if an **Engg Involved** column exists (Yes = assigned) |
| Top 10 Customers | Tickets per Account Name (Ticket) |
| Version Wise Tickets | Table, pie chart, top version named |
| Top 10 Ticket Types | Only if a **Ticket Type** column exists |
| Per module | A fishbone for each recurring issue effect, then one Issue log; single-ticket modules in one "Other modules" log |

Optional columns: Status (Ticket), Engg Involved, Ticket Type, Assigned Team, Created Time.

## Deploy / update on GitHub Pages

**Updating the existing `fishbone-rca` site:**

1. Unzip this package.
2. In the repository, click **Add file → Upload files**.
3. Open the unzipped folder, select everything inside it (Ctrl+A) and drag it into the browser.
   Files with the same names replace the old ones.
4. Click **Commit changes**, wait 1–2 minutes, open the site and press **Ctrl+F5**.

**New repository:** create a Public repository, upload as above, then
**Settings → Pages → Deploy from a branch → main → / (root) → Save**.

## Using it

1. Drop the Excel on the page. Missing headers are reported straight away.
2. **Dashboard** tab: the overview figures, top modules, engineering tickets, customers, versions
   and ticket types.
3. **Presentation** tab: every slide; click thumbnails, use ← → keys, or **Present full screen**.
   The reporting period can be typed here if the sheet has no Created Time column.
4. **RCA tickets and bones** tab: fix any remark that landed on the wrong bone.
   The dashboard's *Issue effects by module* table lists every fishbone slide.
5. **Download PPT**. **Download sorted tickets** gives an Excel showing the bone for each ticket.

## Changing things

* **Keywords** for everyone: edit `config.js` in GitHub. For yourself: **Edit keywords** on the page.
* **Required headers, Top N counts, deck title**: `config.js`.
* **Fishbone image**: open `tools/change-image.html` on the site.

## Files

| File | Purpose |
|---|---|
| `index.html`, `styles.css` | The page |
| `app.js` | Upload, viewer, downloads |
| `data.js` | Reads the Excel, checks headers, sorts and groups tickets |
| `deck.js` | Decides what goes on every slide |
| `render.js` | Draws slides on the page and writes the PPT |
| `config.js` | Settings: headers, bones, keywords, positions |
| `assets/` | Fishbone image and template backgrounds |
| `vendor/` | SheetJS (Excel) and PptxGenJS (PowerPoint) |
| `sample/sample_tickets.xlsx` | Test file: your 49 RCA tickets with made-up Account Name and Issue Effect values |
