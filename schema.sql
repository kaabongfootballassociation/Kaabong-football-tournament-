-- KAABONG FOOTBALL TOURNAMENT / Kaabong District Football Association
create extension if not exists pgcrypto;
create table if not exists public.profiles(id uuid primary key references auth.users(id) on delete cascade, role text not null default 'admin' check(role='admin'));
create table if not exists public.teams(id uuid primary key default gen_random_uuid(), name text not null unique, group_name text not null check(group_name in ('A','B')));
create table if not exists public.matches(id uuid primary key default gen_random_uuid(), group_name text not null check(group_name in ('A','B')), round_no int not null check(round_no between 1 and 5), home_team text not null references public.teams(name), away_team text not null references public.teams(name), home_score int check(home_score is null or home_score>=0), away_score int check(away_score is null or away_score>=0), status text not null default 'scheduled' check(status in ('scheduled','completed')), kickoff_at timestamptz, created_at timestamptz not null default now(), check(home_team<>away_team), check((home_score is null and away_score is null) or (home_score is not null and away_score is not null)));
create table if not exists public.players(id uuid primary key default gen_random_uuid(), team_name text not null references public.teams(name), player_name text not null, shirt_number int, unique(team_name,player_name));
create table if not exists public.goal_events(id uuid primary key default gen_random_uuid(), match_id uuid not null references public.matches(id) on delete cascade, player_id uuid not null references public.players(id), goals int not null default 1 check(goals>0));
insert into public.teams(name,group_name) values
('Brighton FC', 'A'),
('Galaxy FC', 'A'),
('Islam FC', 'A'),
('Alpha United', 'A'),
('Police FC', 'A'),
('Cool Snipers', 'B'),
('Vilcon SC', 'B'),
('SC Villa', 'B'),
('Young Boys FC', 'B'),
('Khoi United', 'B')
on conflict(name) do nothing;
insert into public.matches(group_name,round_no,home_team,away_team) values
('A', 1, 'Galaxy FC', 'Police FC'),
('A', 1, 'Islam FC', 'Alpha United'),
('A', 2, 'Brighton FC', 'Police FC'),
('A', 2, 'Galaxy FC', 'Islam FC'),
('A', 3, 'Brighton FC', 'Alpha United'),
('A', 3, 'Police FC', 'Islam FC'),
('A', 4, 'Brighton FC', 'Islam FC'),
('A', 4, 'Alpha United', 'Galaxy FC'),
('A', 5, 'Brighton FC', 'Galaxy FC'),
('A', 5, 'Alpha United', 'Police FC'),
('B', 1, 'Vilcon SC', 'Khoi United'),
('B', 1, 'SC Villa', 'Young Boys FC'),
('B', 2, 'Cool Snipers', 'Khoi United'),
('B', 2, 'Vilcon SC', 'SC Villa'),
('B', 3, 'Cool Snipers', 'Young Boys FC'),
('B', 3, 'Khoi United', 'SC Villa'),
('B', 4, 'Cool Snipers', 'SC Villa'),
('B', 4, 'Young Boys FC', 'Vilcon SC'),
('B', 5, 'Cool Snipers', 'Vilcon SC'),
('B', 5, 'Young Boys FC', 'Khoi United');
alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.matches enable row level security;
alter table public.players enable row level security;
alter table public.goal_events enable row level security;
create or replace function public.is_tournament_admin() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.profiles where id=auth.uid() and role='admin');
$$;
create policy "Public reads teams" on public.teams for select using(true);
create policy "Public reads matches" on public.matches for select using(true);
create policy "Public reads players" on public.players for select using(true);
create policy "Public reads goal events" on public.goal_events for select using(true);
create policy "Admin manages teams" on public.teams for all using(public.is_tournament_admin()) with check(public.is_tournament_admin());
create policy "Admin manages matches" on public.matches for all using(public.is_tournament_admin()) with check(public.is_tournament_admin());
create policy "Admin manages players" on public.players for all using(public.is_tournament_admin()) with check(public.is_tournament_admin());
create policy "Admin manages goal events" on public.goal_events for all using(public.is_tournament_admin()) with check(public.is_tournament_admin());
create policy "User reads own profile" on public.profiles for select using(auth.uid()=id);
-- Create the single admin user in Supabase Auth, then insert their UUID:
-- insert into public.profiles(id,role) values('YOUR_AUTH_USER_UUID','admin');
-- Disable public sign-ups. Never expose the service_role key in frontend code.
