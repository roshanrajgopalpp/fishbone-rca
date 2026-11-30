# RCA Report Builder

Upload a ticket export and get the complete RCA presentation:

1. Title slide (with reporting period)
2. Tickets Statistical Overview
3. Top 10 Modules
4. Tickets assigned to Engg Team *(only if the sheet has an **Assigned Team** column)*
5. Top Customers (from **Account Name (Ticket)**)
6. Version Wise Tickets
7. Top 10 Ticket Types *(only if the sheet has a **Ticket Type** column)*
8. For every module: **Fishbone** → **Repeated Issue log** → **Unique Issue log**

You can **view the slides on the page** (with full-screen presenting) or **download the PPT**.
Everything runs in the browser; the Excel file is never uploaded to any server.

## Required columns

The sheet must have these headers (capitals, spaces and brackets are ignored):

| Header | Used for |
|---|---|
| Ticket ID | Ref ID in the issue logs |
| Ticket Description | Effect in the issue logs |
| Modules | One fishbone + issue logs per module, Top 10 Modules |
| RCA Remarks | Sorted onto the fishbone bones; RCA in the issue logs |
| Product Version | Build No, Version Wise Tickets, Epiplex Version bone |
| Account Name (Ticket) | Top Customers |

If any are missing, the page says which ones and does not build the report.

Optional: **Status (Ticket)** / **Service Level** (keeps only Closed L1/L2 tickets),
**Ticket Type**, **Assigned Team**.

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
2. Optional: open **Report details** and type the reporting period and the totals
   (tickets handled, closed, assigned to engineering) from your full ticket report.
3. **Presentation** tab: click thumbnails, use ← → keys, or **Present full screen**.
4. **Tickets and bones** tab: fix any remark that landed on the wrong bone.
5. **Download PPT**. **Download sorted tickets** gives an Excel showing the bone for each ticket.

## How tickets are grouped

* **Fishbone**: each RCA remark is sorted onto a bone by keywords (see `config.js`).
* **Repeated Issue log**: the same root cause on 2 or more tickets of a module. Wording
  variants count as the same cause ("Settings corrupted" = "Settings file corrupted").
  Count = number of tickets; all their Ref IDs and builds are listed.
* **Unique Issue log**: root causes seen on one ticket. Tickets with RCA "na" always appear here.
* Long logs continue on "(contd.)" slides.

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
| `sample/sample_tickets.xlsx` | Test file (customer names are made up) |
