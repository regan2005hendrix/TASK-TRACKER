# Google sign-in setup

The current Vercel preview still saves tasks in each browser. Do not invite pilot users until the shared database and access rules have been verified.

The next release needs a dedicated Supabase project for Task Tracker. Do not reuse the DOCUCITE or FASOO projects. Configure Google as the Supabase Auth provider with a Google Cloud Web OAuth client. Add `https://task-tracker-preview-five.vercel.app` as an authorized JavaScript origin. Add `https://<new-project-ref>.supabase.co/auth/v1/callback` as an authorized redirect URI. In Supabase Auth URL configuration, set the site URL to the Vercel URL and add the same URL to allowed redirects. Use only the publishable key in Vite and Vercel. The Google client secret belongs in Supabase Auth provider settings, never in this repo or Vercel frontend variables.

After shared group tables, RLS policies and auth are wired, test with two distinct Google accounts: create and assign a task in account A, verify account B can see and update it, verify a nonmember cannot view it, then verify sign-out. Existing browser-local tasks must not silently be represented as shared data.
