-- =============================================================================
-- RCA Report Builder – Supabase setup
-- Run this ONCE in Supabase: SQL Editor → New query → paste everything → Run.
--
-- BEFORE running: change the email on the last line to the first admin's email.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Emails an admin has added. Only these emails can get an account.
create table if not exists public.allowed_users (
  email      text primary key,
  role       text not null check (role in ('admin', 'user')),
  created_at timestamptz not null default now(),
  created_by uuid
);

-- One row per account: its role. 'disabled' = can sign in but can do nothing.
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  role       text not null check (role in ('admin', 'user', 'disabled')),
  created_at timestamptz not null default now()
);

-- Every accepted Excel upload.
create table if not exists public.uploads (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  email        text,
  file_name    text not null,
  storage_path text not null unique,
  size_bytes   bigint,
  tickets      integer,
  modules      integer,
  created_at   timestamptz not null default now()
);
create index if not exists uploads_created_at_idx on public.uploads (created_at desc);

-- ---------------------------------------------------------------------------
-- Helper: the signed-in person's role (security definer avoids policy loops)
-- ---------------------------------------------------------------------------
create or replace function public.my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

-- ---------------------------------------------------------------------------
-- New accounts: only allowed emails; the profile gets the role the admin chose
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r text;
begin
  select role into r from public.allowed_users where lower(email) = lower(new.email);
  if r is null then
    raise exception 'This email has not been added by an admin';
  end if;
  insert into public.profiles (id, email, role) values (new.id, lower(new.email), r)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row level security: what each role may read and change
-- ---------------------------------------------------------------------------
alter table public.allowed_users enable row level security;
alter table public.profiles      enable row level security;
alter table public.uploads       enable row level security;

-- allowed_users: admins only
drop policy if exists "admins manage allowed users" on public.allowed_users;
create policy "admins manage allowed users" on public.allowed_users
  for all to authenticated
  using (public.my_role() = 'admin')
  with check (public.my_role() = 'admin');

-- profiles: everyone sees their own; admins see and change all
drop policy if exists "read own profile or admin" on public.profiles;
create policy "read own profile or admin" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.my_role() = 'admin');

drop policy if exists "admins change roles" on public.profiles;
create policy "admins change roles" on public.profiles
  for update to authenticated
  using (public.my_role() = 'admin')
  with check (public.my_role() = 'admin');

-- uploads: users add their own; users see their own; admins see and delete all
drop policy if exists "add own uploads" on public.uploads;
create policy "add own uploads" on public.uploads
  for insert to authenticated
  with check (user_id = auth.uid() and public.my_role() in ('admin', 'user'));

drop policy if exists "read own uploads or admin" on public.uploads;
create policy "read own uploads or admin" on public.uploads
  for select to authenticated
  using (user_id = auth.uid() or public.my_role() = 'admin');

drop policy if exists "admins delete uploads" on public.uploads;
create policy "admins delete uploads" on public.uploads
  for delete to authenticated
  using (public.my_role() = 'admin');

-- ---------------------------------------------------------------------------
-- File storage: private bucket, one folder per person
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('rca-uploads', 'rca-uploads', false)
on conflict (id) do nothing;

drop policy if exists "rca: upload into own folder" on storage.objects;
create policy "rca: upload into own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'rca-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.my_role() in ('admin', 'user')
  );

drop policy if exists "rca: read own files or admin" on storage.objects;
create policy "rca: read own files or admin" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'rca-uploads'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.my_role() = 'admin')
  );

drop policy if exists "rca: admins delete files" on storage.objects;
create policy "rca: admins delete files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'rca-uploads' and public.my_role() = 'admin');

-- ---------------------------------------------------------------------------
-- The first admin. CHANGE THIS EMAIL, then create the account in
-- Authentication → Users → Add user (same email, a password, "Auto Confirm User").
-- ---------------------------------------------------------------------------
insert into public.allowed_users (email, role)
values (lower('admin@yourcompany.com'), 'admin')
on conflict (email) do update set role = 'admin';
