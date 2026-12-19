-- Kaabong Football Tournament database schema
-- Use only when creating a NEW Supabase project. Do not rerun on the existing live database.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role = 'admin')
);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  group_name text not null check (group_name in ('A','B')),
  created_at timestamptz default now()
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  group_name text not null check (group_name in ('A','B')),
  round_number integer not null check (round_number between 1 and 5),
  home_team_id uuid not null references public.teams(id),
  away_team_id uuid not null references public.teams(id),
  home_score integer check (home_score is null or home_score >= 0),
  away_score integer check (away_score is null or away_score >= 0),
  status text not null default 'scheduled' check (status in ('scheduled','completed')),
  scheduled_at timestamptz,
  created_at timestamptz default now(),
  check (home_team_id <> away_team_id),
  check ((home_score is null and away_score is null) or (home_score is not null and away_score is not null))
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id),
  name text not null,
  created_at timestamptz default now()
);

create table if not exists public.goal_events (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id),
  player_id uuid not null references public.players(id),
  team_id uuid not null references public.teams(id),
  minute integer check (minute is null or minute between 1 and 130),
  created_at timestamptz default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.matches enable row level security;
alter table public.players enable row level security;
alter table public.goal_events enable row level security;

drop policy if exists "Profiles can be viewed by owner" on public.profiles;
create policy "Profiles can be viewed by owner" on public.profiles
for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Public can view teams" on public.teams;
create policy "Public can view teams" on public.teams
for select to anon, authenticated using (true);
drop policy if exists "Admin can manage teams" on public.teams;
create policy "Admin can manage teams" on public.teams
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Public can view matches" on public.matches;
create policy "Public can view matches" on public.matches
for select to anon, authenticated using (true);
drop policy if exists "Admin can manage matches" on public.matches;
create policy "Admin can manage matches" on public.matches
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Public can view players" on public.players;
create policy "Public can view players" on public.players
for select to anon, authenticated using (true);
drop policy if exists "Admin can manage players" on public.players;
create policy "Admin can manage players" on public.players
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Public can view completed goals" on public.goal_events;
create policy "Public can view completed goals" on public.goal_events
for select to anon, authenticated
using (exists (select 1 from public.matches m where m.id = goal_events.match_id and m.status = 'completed'));
drop policy if exists "Admin can manage goals" on public.goal_events;
create policy "Admin can manage goals" on public.goal_events
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

insert into public.teams(name, group_name) values
('Brighton FC','A'),('Galaxy FC','A'),('Islam FC','A'),('Alpha United','A'),('Police FC','A'),
('Cool Snipers','B'),('Vilcon SC','B'),('SC Villa','B'),('Young Boys FC','B'),('Khoi United','B')
on conflict (name) do nothing;

with fixtures(group_name, round_number, home_name, away_name) as (
  values
  ('A',1,'Galaxy FC','Police FC'),('A',1,'Islam FC','Alpha United'),
  ('A',2,'Brighton FC','Police FC'),('A',2,'Galaxy FC','Islam FC'),
  ('A',3,'Brighton FC','Alpha United'),('A',3,'Police FC','Islam FC'),
  ('A',4,'Brighton FC','Islam FC'),('A',4,'Alpha United','Galaxy FC'),
  ('A',5,'Brighton FC','Galaxy FC'),('A',5,'Alpha United','Police FC'),
  ('B',1,'Vilcon SC','Khoi United'),('B',1,'SC Villa','Young Boys FC'),
  ('B',2,'Cool Snipers','Khoi United'),('B',2,'Vilcon SC','SC Villa'),
  ('B',3,'Cool Snipers','Young Boys FC'),('B',3,'Khoi United','SC Villa'),
  ('B',4,'Cool Snipers','SC Villa'),('B',4,'Young Boys FC','Vilcon SC'),
  ('B',5,'Cool Snipers','Vilcon SC'),('B',5,'Young Boys FC','Khoi United')
)
insert into public.matches(group_name, round_number, home_team_id, away_team_id)
select f.group_name, f.round_number, h.id, a.id
from fixtures f
join public.teams h on h.name = f.home_name
join public.teams a on a.name = f.away_name
where not exists (
  select 1 from public.matches m
  where m.group_name = f.group_name and m.round_number = f.round_number
    and m.home_team_id = h.id and m.away_team_id = a.id
);
