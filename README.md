# RCA Report Builder

Upload the ticket Excel and get the complete RCA presentation, plus a dashboard on the page.

## How the report is built (your RCA process)

1. **Only L1 and L2 tickets** are used (when the sheet has a **Service Level** column; a value counts if it
   starts with "Level 1", "Level 2", "L1" or "L2").
2. **Tickets whose RCA Remarks is N/A** (also NA, n/a, Not Applicable or empty) **are left out** of everything.
3. **Every module gets one fishbone**:
   * the **bones** show the module's RCA remarks as short factors, sorted onto the bones by keyword;
     **a repeated issue is shown only once** (same or similar wording counts as the same issue);
   * the **head (EFFECT)** lists the module's **Issue Effects**, each once, most common first
     (bold black text, no background; more than 3 are listed in the speaker notes).
4. The fishbone is followed by the module's **issue log**: one row per issue with **Count** (how often it
   occurred), **Ref ID** (all ticket numbers), **Build No** (versions), **Factors** and **Effect**.

The file is accepted only if it has these 7 headers: Ticket ID · Ticket Description · Modules · RCA Remarks ·
Product Version · Account Name (Ticket) · Issue Effect. Missing headers are named on the page.

## Login: User portal and Admin portal (Supabase)

With Supabase connected, the site opens on a **Sign in** page with two portals:

| Portal | Who | Can do |
|---|---|---|
| **User portal** | users and admins | Upload the ticket Excel. It is checked for the required headers first; only valid files are stored. Users see a list of their own uploads. |
| **Admin portal** | admins only | Everything: report builder (dashboard, slides, PPT), **Uploads** (latest 10 from everyone, then "Show 10 more"; Open, Download, Delete), **Users** (create users, change role, disable). |

Security is enforced by the database rules in `supabase-setup.sql`, not by the page: only emails an admin has
added can get an account, users can only see and add their own uploads, and disabled accounts can do nothing.
Without Supabase settings, the site works as before: no login, recent uploads kept in the browser.

**Note:** with Supabase, uploaded Excel files (including customer names) are stored in your Supabase project,
not only in the browser. Check this is allowed by your company's data policy.

### One-time setup (about 30 minutes)

1. **Create the project.** Go to [supabase.com](https://supabase.com), sign up (you can use your GitHub account),
   click **New project**, give it a name (e.g. `rca-report`), set a database password (keep it safe) and pick the
   region closest to you. Wait 1–2 minutes until it is ready.
2. **Create the tables and rules.** Open `supabase-setup.sql`, change `admin@yourcompany.com` on the **last line**
   to the first admin's email. In Supabase open **SQL Editor → New query**, paste the whole file, click **Run**.
   It should end with "Success".
3. **Email settings.** **Authentication → Sign In / Providers → Email**:
   * turn **Confirm email** **off**, so people the admin creates can sign in immediately;
   * leave **Allow new users to sign up** **on**. This is needed for the admin's "Create user" button;
     anyone whose email an admin has not added is refused by the database.
4. **Create the first admin.** **Authentication → Users → Add user → Create new user**: the same email as in
   step 2, a password, tick **Auto Confirm User**, click **Create user**.
5. **Connect the site.** **Project Settings → API Keys** (or **API**): copy the **Project URL** and the
   **anon public** key (newer projects call it the **publishable** key). In GitHub open `supabase-config.js`,
   click the pencil, paste them between the quotes of `url` and `anonKey`, click **Commit changes**.
6. **Try it.** Open the site, choose **Admin portal**, sign in with the admin account. In **Users**, create a
   test user; sign out; sign in to the **User portal** as that user and upload an Excel; sign back in as admin
   and check **Uploads**.

Good to know:
* **Forgotten password:** an admin cannot see passwords. Set the person to *Disabled*, or in Supabase
  **Authentication → Users → ⋯ → Send password recovery**. People change their own password with
  **Change password** at the top of the page.
* **Free plan:** a free Supabase project pauses after about a week with no activity; open the Supabase dashboard
  and click **Restore** if the sign-in page says it cannot reach the sign-in service. Free storage is 1 GB.
* **Users can also build reports:** set `userCanViewReport: true` in `supabase-config.js`.

## Theme and recent uploads

* **Theme toggle** (top right): Light (completely white) or Dark. The choice is remembered in each browser.
* **Recent uploads** (when there is no login): the last 10 Excel files opened are kept **in this browser on this computer**
  (IndexedDB). From the start screen, or the **Recent uploads** button, you can **Open** a file again,
  **Download** the original Excel, or **Remove** it. Opening the same file again moves it to the top.
  Files are not shared between computers or people, and clearing the browser's site data deletes them.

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
| Per module | One fishbone (factors on the bones, issue effects at the head), then the module's issue log |

Optional columns: Service Level, Status (Ticket), Engg Involved, Ticket Type, Assigned Team, Created Time.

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
| `app.js` | Upload, viewer, downloads, theme toggle |
| `history.js` | Recent uploads (last 10, stored in the browser; used when there is no login) |
| `auth.js` | Sign-in page, User portal, Admin portal (uploads, users) |
| `supabase-config.js` | Your Supabase Project URL and key |
| `supabase-setup.sql` | Run once in Supabase: tables, storage and security rules |
| `vendor/supabase.js` | Supabase library (v2.119.0) |
| `data.js` | Reads the Excel, checks headers, sorts and groups tickets |
| `deck.js` | Decides what goes on every slide |
| `render.js` | Draws slides on the page and writes the PPT |
| `config.js` | Settings: headers, bones, keywords, positions |
| `assets/` | Fishbone image and template backgrounds |
| `vendor/` | SheetJS (Excel) and PptxGenJS (PowerPoint) |
| `sample/sample_tickets.xlsx` | Test file: your 49 RCA tickets with made-up Account Name, Issue Effect and Service Level values |
