/*
 * Supabase connection. Fill these in from your Supabase project:
 *   Project Settings → API → "Project URL" and the "anon public" key.
 * The anon key is meant to be public: what each person may do is enforced by the
 * database rules created by supabase-setup.sql.
 *
 * Leave url empty to run without login (everything stays in the browser).
 */
window.SUPABASE_CONFIG = {
  url: "",            // e.g. "https://abcdefghijklm.supabase.co"
  anonKey: "",        // the long "anon public" key
  bucket: "rca-uploads",
  // false: the User portal only uploads files. true: users can also see the dashboard and download the PPT.
  userCanViewReport: false,
  uploadsPageSize: 10, // the Admin portal lists the latest 10 uploads ("Show more" loads 10 more)
};
