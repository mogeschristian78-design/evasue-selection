-- MWU EvaSUE Fellowship – Admin dashboard, Phase 1 (additive only: nothing is dropped, renamed or rewritten)
-- Run once in: Supabase dashboard → SQL Editor → New query → paste → Run.

-- 1. New columns on applications (defaults keep every existing row valid; anon INSERT grant is unchanged)
alter table public.applications
  add column if not exists archived boolean not null default false,
  add column if not exists archived_at timestamptz,
  add column if not exists assigned_at timestamptz;

-- 2. Who is an administrator (Supabase Auth user ids)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 3. Audit trail of every assignment / reassignment
create table if not exists public.assignment_history (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id),
  previous_team text references public.teams(name),
  new_team text not null references public.teams(name),
  admin_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists assignment_history_app_idx on public.assignment_history (application_id, created_at desc);

-- 4. Admin check used by every policy and function
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 5. Assign / reassign: one atomic step that also writes the history row
create or replace function public.assign_team(p_id uuid, p_team text) returns void
language plpgsql security definer set search_path = public as $$
declare prev text;
begin
  if not public.is_admin() then raise exception 'not_authorized' using errcode = '42501'; end if;
  select assigned_team into prev from public.applications where id = p_id for update;
  if not found then raise exception 'application_not_found'; end if;
  if prev is not distinct from p_team then raise exception 'already_assigned'; end if;
  update public.applications set assigned_team = p_team, status = 'assigned', assigned_at = now() where id = p_id;
  insert into public.assignment_history (application_id, previous_team, new_team, admin_id)
  values (p_id, prev, p_team, auth.uid());
end $$;

-- 6. Archive / restore (never deletes; assignment and history are kept)
create or replace function public.set_archived(p_id uuid, p_flag boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not_authorized' using errcode = '42501'; end if;
  update public.applications set archived = p_flag, archived_at = case when p_flag then now() end where id = p_id;
  if not found then raise exception 'application_not_found'; end if;
end $$;
revoke all on function public.assign_team(uuid, text), public.set_archived(uuid, boolean) from public, anon;
grant execute on function public.assign_team(uuid, text), public.set_archived(uuid, boolean) to authenticated;

-- 7. Row Level Security: only listed admins get access; visitors (anon) are untouched
alter table public.admin_users enable row level security;
alter table public.assignment_history enable row level security;
revoke all on public.admin_users, public.assignment_history from anon, authenticated;

grant select on public.admin_users, public.assignment_history, public.teams, public.applications,
  public.team_preference_counts to authenticated;
grant update (status, reviewer_notes) on public.applications to authenticated;  -- team + archive go through the functions above

drop policy if exists "Admin reads own row" on public.admin_users;
create policy "Admin reads own row" on public.admin_users for select to authenticated using (user_id = auth.uid());
drop policy if exists "Admin reads history" on public.assignment_history;
create policy "Admin reads history" on public.assignment_history for select to authenticated using (public.is_admin());
drop policy if exists "Admin reads teams" on public.teams;
create policy "Admin reads teams" on public.teams for select to authenticated using (public.is_admin());
drop policy if exists "Admin reads applications" on public.applications;
create policy "Admin reads applications" on public.applications for select to authenticated using (public.is_admin());
drop policy if exists "Admin updates applications" on public.applications;
create policy "Admin updates applications" on public.applications for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 8. AFTER creating your admin user (Authentication → Users → Add user), run this with your email:
-- insert into public.admin_users (user_id) select id from auth.users where email = 'YOUR-ADMIN-EMAIL';
