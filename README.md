# GTEC attendance

A React and Vite attendance workspace with a browser-only demo mode and a Supabase-backed mode. Demo records are examples, not GTEC student records.

## Run locally

1. Install Node.js 20 or newer.
2. Run `npm install`, then `npm run dev`.
3. Without Supabase environment values, the app opens in demo mode. Demo edits stay in local browser storage; email invitations are not sent.

To connect Supabase, copy `.env.example` to `.env.local`, then set the project URL and public anon key. Never put a service-role key in a `VITE_` variable or in the browser.

## Supabase setup

1. Apply `supabase/migrations/202612040001_initial_schema.sql` with the Supabase CLI (`supabase db push`) or the SQL editor.
2. Create the first GTEC Auth user from the Supabase dashboard. The migration creates its staff profile automatically. Promote that account once in the SQL editor:

   ```sql
   update public.profiles
   set role = 'admin'
   where lower(email) = lower('your-admin@example.com');
   ```

3. Configure Supabase Auth email delivery (SMTP) and add your local and production app URLs to the Auth redirect URL allow-list.
4. Set the Edge Function secrets `SUPABASE_SERVICE_ROLE_KEY` and `APP_ORIGIN` (your deployed app origin), then deploy `supabase/functions/invite-user` with `supabase functions deploy invite-user`.
5. Add the project URL and anon key to `.env.local`, restart Vite, and sign in using the invited administrator email.
6. Create classes and students from the app. Attendance records are created when a staff member changes a register status.

The invite Edge Function checks the caller’s Supabase session and administrator role before using the service role to invite an email. Row-level security restricts browser data access to the GTEC organization. The first admin must be provisioned from the Supabase dashboard and promoted out of band.

## Build

Run `npm run build` to type-check and create the production bundle in `dist/`.
