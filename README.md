# Grace City Connect

Grace City Church's mobile-friendly registration app. It supports individual and household registration, optional household-wide and personal ministry interests, and a private dashboard with search, filtering, CSV export, and whole-registration deletion.

## Run the fictional demo

Install Node.js 24 and run these commands from this folder.

```sh
npm ci
npm run dev
```

Open the local address Vite prints. Choose either registration path, or select **Admin sign-in** in the footer to open the fictional dashboard. Demo changes last until you reload. Use fictional details only. A production build defaults to intake disabled unless its public settings are provided.

```sh
npm test
npm run build
```

## Test on your phone

Install Cloudflare's tunnel tool once on Windows with `winget.exe install --id Cloudflare.cloudflared --exact`. Reopen your terminal after installing it so the new command is available.

From the project folder, run `npm run test:phone` in Git Bash or `npm.cmd run test:phone` in PowerShell. The command starts Vite in demo mode and opens a Cloudflare Quick Tunnel. If port 5180 is in use, Vite selects the next available port and the tunnel uses that port automatically.

Open the `https://…trycloudflare.com` link printed in the terminal on your phone. Anyone with the link can open the demo while it is running. Use fictional details and press Ctrl+C when you finish to stop the preview and tunnel.

## Enable Geoapify address suggestions

Create a free project at [Geoapify](https://myprojects.geoapify.com/), then add the key to `.env.local` as `VITE_GEOAPIFY_API_KEY`. Restrict the browser key to your testing and live website origins in Geoapify. For phone previews, use the current tunnel origin because it changes when you restart the tunnel.

Restart Vite or `npm run test:phone`. Open **Mailing address**, click **Search for an address**, and choose a US street address from the suggestions. Check the filled fields and enter an apartment or suite as needed. The app sends only what you type into the separate search field to Geoapify. Manual entry remains available.

For GitHub Pages, set `VITE_GEOAPIFY_API_KEY` as a repository or deployment environment variable and rebuild.

## Set up staging

1. Create a disposable Supabase project. Install the Supabase CLI, run `supabase login`, link to that staging project with `supabase link --project-ref YOUR_STAGING_REF`, and apply the migration with `supabase db push`. Run `supabase/tests/access.sql` as postgres on the empty staging database using the SQL Editor. The fixture rolls back and assumes there are no other registration records.
2. In Supabase Auth, disable public signups, manually create approved administrator accounts with confirmed email addresses and unique passwords, and ensure TOTP MFA enrollment and verification are enabled. Add each approved account's Auth user UUID via SQL Editor.

   ```sql
   insert into grace_private.admin_users(user_id) values ('YOUR_AUTH_USER_UUID');
   ```

   Remove the corresponding allowlist row and revoke the person's Auth sessions when access ends. On first sign-in the dashboard prompts a listed administrator to enroll an authenticator. Database operations independently require both an allowlisted user and a verified MFA session.
3. Create a managed Cloudflare Turnstile widget for the staging frontend hostname. Configure Supabase Edge Function secrets `TURNSTILE_SECRET_KEY`, `REGISTRATION_ORIGIN` (exact frontend origin with no path or trailing slash, e.g. `https://ORG.github.io`), and `REGISTRATION_DEDUPE_SECRET` (a random value of at least 32 characters). The handler uses Supabase's built-in server-side secret key or legacy service-role key. Set secrets through the Supabase dashboard. Deploy the function with `supabase functions deploy submit-registration`. Its public endpoint checks Turnstile proof, hostname and action before writing, validates fields, limits payload size, and suppresses exact duplicates for 24 hours. The database limits verified submissions globally to 30 per minute. Shared throttling is expected during bursts.
4. Copy `.env.example` to `.env.local` and fill the public values. For localhost staging, set the function origin to the exact local address and use a widget that supports the local hostname. The standard Turnstile dummy response lacks the action field used by this handler, so use a separately configured real widget for end-to-end staging tests.
5. Test both public flows with fictional data, including four people with different interests and a minor. Verify consent and records after refresh, retry an identical submission, and try an invalid or expired CAPTCHA token. Verify anonymous and non-admin access is denied through the Data API, including requests for a known test ID and the admin RPCs. Confirm a listed password-only session is denied, a listed MFA session can view/filter/export/delete, and deleting a household clears members and both kinds of interests. Verify offboarding by removing a test admin from the allowlist and trying to export again.

## Deploy to GitHub Pages

Put this project at the repository root and set **Settings → Pages → Source** to GitHub Actions. Add the public `VITE_*` values from `.env.example` as repository or `github-pages` environment variables. The provided workflow runs manually after the staging checks pass and deploys only the built static files. Relative asset paths and hash routes such as `/#household` and `/#admin` work from the repository subpath. Set the Turnstile hostname and function origin for the Pages site, and verify HTTPS and the workflows on the final URL before sharing it. Provision and test the production Supabase project separately. Never commit real submissions, exports, passwords, or server keys.

## Privacy and retention before launch

- Emergency contacts are optional. A household can share one contact or list separate contacts. Ask for their permission before entering their information. Only approved administrators can view or export these details alongside registration records. Apply the emergency contact migration before deploying the updated submission function.

- Confirm the church's public corrections and removal email address and retention period, then set `VITE_PRIVACY_EMAIL` and `VITE_RETENTION_DAYS` accordingly. The app requires them before enabling live intake.
- Assign an administrator to review retention regularly. The app displays the configured period but does not schedule purges. An authorized database operator can delete expired rows with the following SQL after replacing 90 with the church's approved number of days. Deletion cascades to associated rows. Confirm the active record and backup retention separately.
- Store CSV exports in approved restricted storage and delete copies on the same schedule. Confirm how the church verifies deletion requests and handles corrections. The dashboard deletes entire submissions, so coordinate member-only corrections or removals with the authorized database operator.
- Limit account access to designated staff and review project logging and backup settings. No form contents are written to the Edge Function's application logs.
- Change ministry categories in `supabase/functions/_shared/model.ts` and a corresponding database migration. Keep slugs stable for existing interest records.
- The supplied church mark was cropped from the approved concept. The frontend requires contact information for an adult primary registrant and permits up to 20 people per household. Household-wide interests stay separate from personal interests.

```sql
delete from public.submissions where created_at < now() - interval '90 days';
```

The included checks are a launch prerequisite. Live Supabase Auth, Turnstile, and Pages deployment need to be verified with the church's projects and settings.
