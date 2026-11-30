# Fishbone RCA

Upload a ticket export and get a PowerPoint with one fishbone slide per module.

Everything runs in the browser: the Excel file is read on the user's own computer
and is **never uploaded to any server**. GitHub only hosts the page.

## Put it online with GitHub Pages (free, about 5 minutes)

1. Sign in to [github.com](https://github.com) and click **New repository**.
   Name it e.g. `fishbone-rca`, choose **Public**, and click **Create repository**.
2. On the new repository page click **uploading an existing file**.
   Drag in **everything inside this folder** (`index.html`, `app.js`, `styles.css`,
   `config.js`, `README.md` and the `assets`, `vendor` and `tools` folders).
   Click **Commit changes**.
3. Go to **Settings → Pages**. Under *Build and deployment* choose
   **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
4. After a minute or two the page is live at
   `https://YOUR-USERNAME.github.io/fishbone-rca/`. Share that link with your team.

> The page address is public, but nobody can see anyone's ticket data:
> the file never leaves the browser that opened it. A *private* repository
> can only publish Pages on a paid GitHub plan.

## Using it

1. Open the page and drop the tickets Excel on it (or click *choose a file*).
2. Click a module to see its fishbone slide. Check the **Tickets** table at the
   bottom and change any remark that landed on the wrong bone.
3. Click **Download PPT**. **Download sorted tickets** gives an Excel showing
   which bone every ticket went to.

The sheet needs **Modules** and **RCA Remarks** columns. **Product Version**,
**Ticket ID**, **Status (Ticket)** and **Service Level** are used when present
(only Closed, Level 1 / Level 2 tickets are kept when those columns exist).

## Changing keywords

- **For yourself:** click **Edit keywords** on the page. Saved in your browser only.
- **For everyone:** edit `config.js` in GitHub (pencil icon), change a
  `keywords` list, and commit. The site updates in about a minute.

`setting` matches the whole word only; `setting*` also matches *settings*,
*setting's* and so on.

## Changing the fishbone image

Open `tools/change-image.html` from the live site
(`https://YOUR-USERNAME.github.io/fishbone-rca/tools/change-image.html`),
pick the new image and replace `assets/fishbone-image.js` with the file it
downloads.

## Using it without the internet

Download the repository (**Code → Download ZIP**), unzip it and double-click
`index.html`. Everything it needs is in the folder.

## What's inside

| File | Purpose |
|---|---|
| `index.html`, `styles.css`, `app.js` | The page |
| `config.js` | Bones, keywords, column names, filters, text positions |
| `assets/fishbone-image.js` | The fishbone background image |
| `vendor/` | SheetJS (reads Excel) and PptxGenJS (writes PowerPoint) |
| `tools/change-image.html` | Helper for swapping the background image |
