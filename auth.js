/*
 * Login and portals (Supabase).
 *   No Supabase settings  -> the tool runs without login (everything in the browser).
 *   With Supabase settings -> sign-in page with two portals:
 *     User portal : upload the Excel only (headers are checked first).
 *     Admin portal: report builder + all uploads (open / download / delete) + user management.
 * What each role may do is enforced by the database rules in supabase-setup.sql;
 * this file only decides what to show.
 */
(() => {
  "use strict";
  const RCA = window.RCA;
  const APP = RCA.app;
  const S = window.SUPABASE_CONFIG || {};
  const $ = (s) => document.querySelector(s);
  const esc = APP.esc;

  // ---------------------------------------------------------------------------
  // No Supabase configured: original tool, no login
  // ---------------------------------------------------------------------------
  if (!S.url || !S.anonKey || !window.supabase) {
    APP.showBuilder(true);
    return;
  }

  RCA.cloud = true;
  const sb = window.supabase.createClient(S.url, S.anonKey);
  const BUCKET = S.bucket || "rca-uploads";
  const PAGE = S.uploadsPageSize || 10;
  let me = null;        // { id, email, role }
  let portal = "user";  // chosen on the sign-in page
  let uploadsShown = PAGE;

  const views = ["#loginScreen", "#adminNav", "#adminUploads", "#adminUsers", "#userPortal"];
  const show = (...ids) => views.forEach((v) => { $(v).hidden = !ids.includes(v); });
  const when = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round((n || 0) / 1024)) + " KB");

  // ---------------------------------------------------------------------------
  // Sign in / out
  // ---------------------------------------------------------------------------
  function setPortal(p) {
    portal = p;
    $("#portalUser").setAttribute("aria-selected", p === "user");
    $("#portalAdmin").setAttribute("aria-selected", p === "admin");
    $("#loginBtn").textContent = p === "admin" ? "Sign in to the admin portal" : "Sign in to the user portal";
    $("#portalHint").textContent = p === "admin"
      ? "Build the RCA report, see every uploaded Excel and manage users."
      : "Upload the ticket Excel for the RCA report.";
    try { localStorage.setItem("rca-portal", p); } catch (e) { /* ignore */ }
  }

  function showLogin(message) {
    me = null;
    RCA.onAccepted = null;
    RCA.openUploads = null;
    APP.hideBuilder();
    APP.reset();
    $("#account").hidden = true;
    show("#loginScreen");
    const err = $("#loginError");
    err.textContent = message || "";
    err.hidden = !message;
    $("#loginPassword").value = "";
  }

  async function loadProfile(user) {
    const { data, error } = await sb.from("profiles").select("id, email, role").eq("id", user.id).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function enter(user, wanted) {
    const profile = await loadProfile(user);
    if (!profile) { await sb.auth.signOut(); return showLogin("This account has no access. Ask an admin to add you."); }
    if (profile.role === "disabled") { await sb.auth.signOut(); return showLogin("This account has been disabled. Contact an admin."); }
    if (wanted === "admin" && profile.role !== "admin") {
      await sb.auth.signOut();
      return showLogin("This account does not have admin access. Use the User portal.");
    }
    me = profile;
    $("#account").hidden = false;
    $("#whoEmail").textContent = me.email;
    $("#whoRole").textContent = wanted === "admin" ? "Admin portal" : "User portal";
    if (wanted === "admin") enterAdmin(); else enterUser();
  }

  async function signIn(e) {
    e.preventDefault();
    const btn = $("#loginBtn");
    btn.disabled = true;
    $("#loginError").hidden = true;
    try {
      const { data, error } = await sb.auth.signInWithPassword({
        email: $("#loginEmail").value.trim(), password: $("#loginPassword").value });
      if (error) throw new Error(error.message === "Invalid login credentials" ? "Wrong email or password." : error.message);
      await enter(data.user, portal);
    } catch (err) {
      showLogin(err.message || String(err));
    } finally {
      btn.disabled = false;
    }
  }

  async function signOut() {
    await sb.auth.signOut();
    showLogin("");
  }

  // ---------------------------------------------------------------------------
  // Saving an accepted Excel (both portals)
  // ---------------------------------------------------------------------------
  async function storeUpload(file, summary) {
    const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-120);
    const path = `${me.id}/${Date.now()}_${safe}`;
    const up = await sb.storage.from(BUCKET).upload(path, file, {
      contentType: file.type || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", upsert: false });
    if (up.error) throw new Error("Upload failed: " + up.error.message);
    const ins = await sb.from("uploads").insert({ user_id: me.id, email: me.email, file_name: file.name, storage_path: path,
      size_bytes: file.size, tickets: summary.tickets, modules: summary.modules });
    if (ins.error) {
      await sb.storage.from(BUCKET).remove([path]);
      throw new Error("Upload failed: " + ins.error.message);
    }
  }

  // ---------------------------------------------------------------------------
  // User portal: upload only
  // ---------------------------------------------------------------------------
  function enterUser() {
    if (S.userCanViewReport) {
      // optional: users may also build the report (no Uploads / Users tabs)
      show();
      APP.showBuilder(false);
      RCA.onAccepted = (file, summary) => storeUpload(file, summary)
        .then(() => APP.toast(`${file.name} uploaded`)).catch((e) => APP.toast(e.message));
      return;
    }
    APP.hideBuilder();
    show("#userPortal");
    const req = Object.values(APP.config().columns).filter((c) => c.required).map((c) => c.header);
    $("#userRequired").innerHTML = req.map((h) => `<li>${esc(h)}</li>`).join("");
    $("#userResult").hidden = true;
    loadMyUploads();
  }

  async function userUpload(file) {
    if (!file) return;
    const box = $("#userResult");
    box.hidden = false;
    box.className = "upload-result";
    box.textContent = `Checking ${file.name}…`;
    try {
      const cfg = APP.config();
      const res = await RCA.readTickets(file, cfg);
      const req = Object.values(cfg.columns).filter((c) => c.required).map((c) => c.header);
      $("#userRequired").innerHTML = req.map((h) =>
        `<li class="${res.ok ? "present" : res.missing.includes(h) ? "missing" : "present"}">${esc(h)}</li>`).join("");
      if (!res.ok) {
        box.className = "upload-result bad";
        box.innerHTML = `<b>${esc(file.name)} was not uploaded:</b> ${res.missing.length} required column${res.missing.length === 1 ? " is" : "s are"} missing
          (${res.missing.map(esc).join(", ")}). Add ${res.missing.length === 1 ? "it" : "them"} to the header row and upload again.`;
        return;
      }
      if (!res.rows.length) {
        box.className = "upload-result bad";
        box.innerHTML = `<b>${esc(file.name)} was not uploaded:</b> it has no tickets to report on (all are non-L1/L2 or have RCA Remarks = N/A).`;
        return;
      }
      box.textContent = `Uploading ${file.name}…`;
      const modules = new Set(res.rows.map((t) => t.module)).size;
      await storeUpload(file, { tickets: res.rows.length, modules });
      box.className = "upload-result good";
      box.innerHTML = `<b>${esc(file.name)} uploaded.</b> ${res.rows.length} tickets across ${modules} modules` +
        (res.excluded ? ` (${res.excluded} with RCA Remarks = N/A not counted)` : "") + ". The admin can now build the report.";
      loadMyUploads();
    } catch (e) {
      box.className = "upload-result bad";
      box.textContent = e.message || String(e);
    }
  }

  async function loadMyUploads() {
    const { data, error } = await sb.from("uploads").select("file_name, created_at, tickets, modules")
      .eq("user_id", me.id).order("created_at", { ascending: false }).range(0, PAGE - 1);
    $("#userUploads").innerHTML = error ? `<p class="recent-empty">${esc(error.message)}</p>`
      : !data.length ? `<p class="recent-empty">You have not uploaded any files yet.</p>`
      : `<ul class="recent-list">${data.map((u) => `<li><span class="fname">${esc(u.file_name)}</span>
          <span class="meta">${when(u.created_at)} · ${u.tickets ?? "?"} tickets, ${u.modules ?? "?"} modules</span></li>`).join("")}</ul>`;
  }

  // ---------------------------------------------------------------------------
  // Admin portal
  // ---------------------------------------------------------------------------
  function enterAdmin() {
    RCA.onAccepted = (file, summary) => storeUpload(file, summary)
      .then(() => APP.toast(`${file.name} saved to Uploads`)).catch((e) => APP.toast(e.message));
    RCA.openUploads = () => adminTab("uploads");
    adminTab("builder");
  }

  function adminTab(tab) {
    ["builder", "uploads", "users"].forEach((t) =>
      $("#nav" + t[0].toUpperCase() + t.slice(1)).setAttribute("aria-selected", t === tab));
    if (tab === "builder") { show("#adminNav"); APP.showBuilder(false); }
    else { APP.hideBuilder(); show("#adminNav", tab === "uploads" ? "#adminUploads" : "#adminUsers"); }
    if (tab === "uploads") { uploadsShown = PAGE; loadUploads(); }
    if (tab === "users") loadUsers();
  }

  async function loadUploads() {
    const { data, error } = await sb.from("uploads").select("*").order("created_at", { ascending: false }).range(0, uploadsShown);
    if (error) { $("#uploadsNote").textContent = error.message; return; }
    const rows = data.slice(0, uploadsShown);
    $("#uploadsTable").innerHTML = `<thead><tr><th>File</th><th>Uploaded by</th><th>When</th><th>Tickets</th><th>Size</th><th></th></tr></thead>
      <tbody>${rows.map((u) => `<tr>
        <td><b>${esc(u.file_name)}</b></td><td>${esc(u.email || "")}</td><td>${when(u.created_at)}</td>
        <td>${u.tickets ?? ""}${u.modules != null ? ` <span class="sub-inline">(${u.modules} modules)</span>` : ""}</td><td>${kb(u.size_bytes)}</td>
        <td class="row-actions">
          <button type="button" class="primary" data-act="open" data-id="${u.id}">Open</button>
          <button type="button" class="ghost" data-act="download" data-id="${u.id}">Download</button>
          <button type="button" class="ghost" data-act="delete" data-id="${u.id}">Delete</button>
        </td></tr>`).join("")}</tbody>`;
    $("#uploadsTable").dataset.rows = JSON.stringify(rows.map((u) => ({ id: u.id, name: u.file_name, path: u.storage_path })));
    $("#uploadsNote").textContent = rows.length ? `Showing the latest ${rows.length} upload${rows.length === 1 ? "" : "s"}.` : "No uploads yet.";
    $("#uploadsMore").hidden = data.length <= uploadsShown;
  }

  async function onUploadAction(e) {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const row = JSON.parse($("#uploadsTable").dataset.rows || "[]").find((r) => r.id === +btn.dataset.id);
    if (!row) return;
    if (btn.dataset.act === "delete") {
      if (!confirm(`Delete ${row.name}? This removes the file for everyone.`)) return;
      const rm = await sb.storage.from(BUCKET).remove([row.path]);
      const del = await sb.from("uploads").delete().eq("id", row.id);
      APP.toast(rm.error || del.error ? `Could not delete: ${(rm.error || del.error).message}` : `Deleted ${row.name}`);
      loadUploads();
      return;
    }
    btn.disabled = true;
    const { data, error } = await sb.storage.from(BUCKET).download(row.path);
    btn.disabled = false;
    if (error) { APP.toast(`Could not get the file: ${error.message}`); return; }
    if (btn.dataset.act === "download") {
      APP.saveBlob(data, row.name);
    } else {
      adminTab("builder");
      APP.handleFile(new File([data], row.name, { type: data.type }), { skipSave: true });
    }
  }

  // ---- users -------------------------------------------------------------------
  async function loadUsers() {
    const [p, a] = await Promise.all([
      sb.from("profiles").select("id, email, role, created_at").order("email"),
      sb.from("allowed_users").select("email, role, created_at"),
    ]);
    if (p.error || a.error) { $("#usersTable").innerHTML = `<tr><td>${esc((p.error || a.error).message)}</td></tr>`; return; }
    const have = new Set(p.data.map((u) => u.email.toLowerCase()));
    const waiting = a.data.filter((u) => !have.has(u.email.toLowerCase()));
    const opt = (v, cur, label) => `<option value="${v}"${v === cur ? " selected" : ""}>${label}</option>`;
    $("#usersTable").innerHTML = `<thead><tr><th>Email</th><th>Role</th><th>Account</th><th>Added</th></tr></thead><tbody>` +
      p.data.map((u) => `<tr><td>${esc(u.email)}${u.id === me.id ? ` <span class="sub-inline">(you)</span>` : ""}</td>
        <td><select data-uid="${u.id}" data-email="${esc(u.email)}" aria-label="Role for ${esc(u.email)}"${u.id === me.id ? " disabled" : ""}>
          ${opt("user", u.role, "User")}${opt("admin", u.role, "Admin")}${opt("disabled", u.role, "Disabled")}</select></td>
        <td>${u.role === "disabled" ? "Disabled" : "Active"}</td><td>${when(u.created_at)}</td></tr>`).join("") +
      waiting.map((u) => `<tr><td>${esc(u.email)}</td><td>${u.role === "admin" ? "Admin" : "User"}</td>
        <td>Waiting for email confirmation</td><td>${when(u.created_at)}</td></tr>`).join("") + `</tbody>`;
  }

  async function onRoleChange(e) {
    const sel = e.target.closest("select[data-uid]");
    if (!sel) return;
    const role = sel.value;
    const up = await sb.from("profiles").update({ role }).eq("id", sel.dataset.uid);
    if (!up.error && role !== "disabled") {
      await sb.from("allowed_users").upsert({ email: sel.dataset.email, role }, { onConflict: "email" });
    }
    APP.toast(up.error ? `Could not change the role: ${up.error.message}` : `${sel.dataset.email} is now ${role === "disabled" ? "disabled" : role}`);
    loadUsers();
  }

  async function createUser(e) {
    e.preventDefault();
    const email = $("#newEmail").value.trim().toLowerCase();
    const password = $("#newPassword").value;
    const role = $("#newRole").value;
    const msg = $("#newUserMsg");
    const btn = $("#newUserBtn");
    btn.disabled = true;
    msg.textContent = "Creating…";
    try {
      // 1. allow the email (only admins can)
      const al = await sb.from("allowed_users").upsert({ email, role, created_by: me.id }, { onConflict: "email" });
      if (al.error) throw new Error(al.error.message);
      // 2. create the account with a separate client, so the admin stays signed in
      const tmp = window.supabase.createClient(S.url, S.anonKey,
        { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "rca-new-user" } });
      const { data, error } = await tmp.auth.signUp({ email, password });
      if (error) throw new Error(/registered/i.test(error.message) ? `${email} already has an account. Change its role in the list below.` : error.message);
      msg.textContent = data.session || (data.user && data.user.confirmed_at)
        ? `Created ${email} (${role}). They can sign in now with the temporary password.`
        : `Created ${email} (${role}). They must click the confirmation link in their email before signing in.`;
      $("#newUserForm").reset();
      loadUsers();
    } catch (err) {
      msg.textContent = `Not created: ${err.message || err}`;
    } finally {
      btn.disabled = false;
    }
  }

  // ---- change password -----------------------------------------------------------
  async function changePassword(e) {
    e.preventDefault();
    const err = $("#pwError");
    if ($("#pw1").value !== $("#pw2").value) { err.textContent = "The two passwords are different."; err.hidden = false; return; }
    const { error } = await sb.auth.updateUser({ password: $("#pw1").value });
    if (error) { err.textContent = error.message; err.hidden = false; return; }
    $("#pwDialog").close();
    $("#pwForm").reset();
    APP.toast("Password changed");
  }

  // ---------------------------------------------------------------------------
  // Events + start
  // ---------------------------------------------------------------------------
  $("#portalUser").addEventListener("click", () => setPortal("user"));
  $("#portalAdmin").addEventListener("click", () => setPortal("admin"));
  $("#loginForm").addEventListener("submit", signIn);
  $("#btnSignOut").addEventListener("click", signOut);
  $("#btnChangePw").addEventListener("click", () => { $("#pwError").hidden = true; $("#pwDialog").showModal(); });
  $("#pwCancel").addEventListener("click", () => $("#pwDialog").close());
  $("#pwForm").addEventListener("submit", changePassword);
  $("#navBuilder").addEventListener("click", () => adminTab("builder"));
  $("#navUploads").addEventListener("click", () => adminTab("uploads"));
  $("#navUsers").addEventListener("click", () => adminTab("users"));
  $("#uploadsTable").addEventListener("click", onUploadAction);
  $("#uploadsRefresh").addEventListener("click", loadUploads);
  $("#uploadsMore").addEventListener("click", () => { uploadsShown += PAGE; loadUploads(); });
  $("#usersTable").addEventListener("change", onRoleChange);
  $("#usersRefresh").addEventListener("click", loadUsers);
  $("#newUserForm").addEventListener("submit", createUser);
  $("#userFile").addEventListener("change", (e) => { userUpload(e.target.files[0]); e.target.value = ""; });
  const ud = $("#userDrop");
  ["dragenter", "dragover"].forEach((ev) => ud.addEventListener(ev, (e) => { e.preventDefault(); ud.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => ud.addEventListener(ev, () => ud.classList.remove("over")));
  ud.addEventListener("drop", (e) => { e.preventDefault(); e.stopPropagation(); userUpload(e.dataTransfer.files[0]); });

  (async () => {
    let saved = "user";
    try { saved = localStorage.getItem("rca-portal") || "user"; } catch (e) { /* ignore */ }
    setPortal(saved);
    APP.hideBuilder();
    try {
      const { data } = await sb.auth.getSession();
      if (data.session) await enter(data.session.user, saved);
      else showLogin("");
    } catch (e) {
      showLogin("Could not reach the sign-in service. Check your connection, or the Supabase settings.");
    }
  })();
})();
