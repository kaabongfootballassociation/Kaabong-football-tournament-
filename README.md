# KAABONG FOOTBALL TOURNAMENT — website starter
Organiser: Kaabong District Football Association. Blue-and-white branding.

## Included
Responsive public pages; 10 teams and 20 group fixtures; completed results; calculated group standings; knockout pairing outline; private administrator login and score entry; Supabase schema with public read and admin-only write policies.

## Run locally
1. Install Node.js LTS.
2. Extract this folder and run `npm install`.
3. Copy `.env.example` to `.env`; fill in your Supabase project URL and publishable/anon key.
4. Run `npm run dev` and open the local URL shown.
Without Supabase settings, this is a preview. Scores entered in preview mode are temporary.

## Connect Supabase
1. Create a Supabase project and run `supabase/schema.sql` in its SQL Editor.
2. In Authentication, create the one administrator user. Disable public sign-ups.
3. Copy that user's UUID from Authentication > Users and run:
   `insert into public.profiles(id,role) values('YOUR_AUTH_USER_UUID','admin');`
4. Add the project URL and publishable/anon key to `.env`, then restart.
5. Test the site while logged out: visitors should be able to read, not write.

Never put the Supabase service_role key in frontend code or share it in chat. Row Level Security enforces write permissions.

## Publish on a free address initially
Push the project to GitHub, import it into Vercel, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then deploy. Vercel provides a `*.vercel.app` address. Check current plan terms for eligibility.

## Still needed
Official tie-break rules; player names, teams and shirt numbers; tournament dates and venue; optional logo; administrator account and access test.

## Current status
This is a starter project, not a deployed or connected live website. Top Scorers is a placeholder until player and goal-event entry is added.
