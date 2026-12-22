# KAABONG FOOTBALL TOURNAMENT — Kaabong District Football Association

Official tournament website for the 10-team competition.

## Website features
- Public home page, fixtures, completed results, group standings and knockout bracket.
- Administrator sign-in with Supabase Auth.
- Administrator score publishing.
- Player registration and goal recording.
- Automatically calculated group tables and top-scorers leaderboard.
- Responsive mobile layout.

## Existing live project — important
The current production Supabase project already contains the tournament's 10 teams, 20 fixtures and administrator profile. **Do not run \`schema.sql\` against that existing project.** The file is for a fresh Supabase project only. Running setup SQL on the live project is unnecessary and could change access policies.

## Local development
1. Install Node.js LTS.
2. Run \`npm install\`.
3. Create \`.env\` with:
   \`VITE_SUPABASE_URL=your-project-url\`
   \`VITE_SUPABASE_ANON_KEY=your-publishable-or-anon-key\`
4. Run \`npm run dev\`.

Never put a Supabase service-role or secret key in frontend code.

## Fresh Supabase setup
For a completely new project only:
1. Run \`schema.sql\` in the Supabase SQL Editor.
2. Create the administrator in Supabase Authentication.
3. Copy that user's UUID and insert the profile:
   \`insert into public.profiles(id, role) values ('AUTH_USER_UUID', 'admin');\`
4. Add the project's URL and publishable/anon key to the Vercel environment variables.
5. Add the deployed website URL to Supabase Auth's allowed redirect URLs. For password recovery, allow the deployed origin with the \`/?password-reset=1\` path (or a matching wildcard).

## Deployment
The GitHub repository is connected to Vercel. Set \`VITE_SUPABASE_URL\` and \`VITE_SUPABASE_ANON_KEY\` in the Vercel project environment variables, then deploy. Test the Vercel preview before merging changes into \`main\`.

## Still to be supplied by the association
- Official tournament dates, venue and kick-off times.
- Player names, shirt numbers and teams.
- Confirmed tie-break rules.
- Official association logo, if available.
