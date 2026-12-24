# Grace City Connect

Grace City Church's mobile-friendly registration app. It supports individual and household registration, optional household-wide and personal ministry interests, and a private dashboard with search, filtering, CSV export, and whole-registration deletion. Optional member accounts let a verified owner link a new submission and update their individual or household registration.

## Infrastructure and service accounts

Setup contact and account email: **applicationsbyPaul@gmail.com**. Keep this address as the
setup reference; verify the signed-in account in each provider dashboard when managing access.
The provider login is separate from member and administrator accounts inside Grace City Connect.

| Service | Website | Role and current setup |
| --- | --- | --- |
| Supabase | [Dashboard](https://supabase.com/dashboard) | Organization and project named **Grace City Connect**. Hosts Postgres, member and administrator authentication, database access rules, and the `submit-registration` Edge Function. Three database migrations applied and access fixtures reported passing. Function deployment and real authentication still need end-to-end verification. |
| Cloudflare Turnstile | [Cloudflare dashboard](https://dash.cloudflare.com/) | Widget named **Grace City Connect**, configured for `localhost` during setup. Protects registration and email-code requests. Site key configured locally and widget secret saved in Supabase Edge Function secrets. Supabase Auth CAPTCHA configuration still needs verification. |
| Geoapify | [Projects dashboard](https://myprojects.geoapify.com/) | Optional address autocomplete. Manual address entry works without it. Restrict any browser API key to approved local and deployed origins. |
| GitHub and GitHub Pages | [GitHub](https://github.com/) | Repository collaboration and an available static hosting path through `.github/workflows/pages.yml`. Public deployment has not been confirmed. |
| Email delivery provider | To be selected | Production SMTP for Supabase sign-in codes. Sender verification, delivery limits, and email templates remain part of launch setup. |

### How the services connect

The React and TypeScript frontend runs through Vite locally and builds to static files for hosting.
The browser uses Supabase Auth for sign-in and authorized database RPCs for member and administrator
features. Administrator access additionally requires the database allowlist and authenticator MFA.

Registration creates and updates go through the Supabase `submit-registration` Edge Function.
It validates the payload, verifies Turnstile with Cloudflare, verifies signed-in callers through
Supabase Auth, and invokes restricted database functions. Address search separately calls Geoapify
when its optional key is configured.

### Environments and configuration

Hosted Supabase is reserved for production data. `npm run dev` now starts a fictional demo and
explicitly ignores hosted keys, even when `.env.local` contains them. `npm run test:integration`
uses the local Supabase Docker stack. To deliberately preview the hosted project, use
`npm run dev:production`; it prints a production notice and requires a hosted HTTPS URL and key.
The terminal prints the frontend address, normally `http://localhost:5173`.

- `.env.production.local` is the preferred location for hosted public `VITE_*` settings. Existing
  `.env.local` values remain supported and have not been moved or changed. These include the URL, publishable key,
  Turnstile site key, privacy contact, retention days, and member-account feature flag.
- Supabase **Edge Functions → Secrets** holds `TURNSTILE_SECRET_KEY`, `REGISTRATION_ORIGIN`,
  and `REGISTRATION_DEDUPE_SECRET`. The origin must match the frontend exactly, without a trailing slash.
- Supabase **Authentication** separately holds email provider, email template, and Auth CAPTCHA
  configuration. Saving the Turnstile secret for the Edge Function does not configure Auth CAPTCHA.
- Passwords and private credentials belong in a password manager or the relevant provider's secret
  settings. Never place them in this README, source control, or a `VITE_*` variable.

Before collecting real church information, finish live verification, confirm privacy and retention
policy, and rehearse backup restoration. Use a separate development environment for destructive tests
after launch. Apply schema changes with migrations; preserve actual records with backups.

See [the project completion plan](docs/project-completion-plan.md) for remaining work, launch checks,
and the later events, calendar, and reminders milestones.

## Run the fictional demo

### Code formatting

The project uses the Prettier settings in `.prettierrc.json`: single quotes, no semicolons,
and a 100-character line width. In VS Code, use **Format Document** with the Prettier extension.
Keep multi-step event handlers in named functions and use descriptive state names, such as
`isSigningOut` and `editingRegistration`. Simple field updates can stay inline.
Use explicit control-flow braces and functional state updates when the next value depends on the
previous value. See `AGENTS.md` for the full refactoring safeguards and future-change standards.

### Local development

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

## Automated browser tests

Playwright covers the main registration and member journeys on desktop and mobile Chromium.
Run `npm run test:e2e:install` once, then `npm run test:e2e`. The runner starts a separate demo
server on port 5185 and blocks external requests, so tests do not write to the hosted Supabase project.
Run `npm run test:e2e:ui` for the interactive test runner or `npm run test:e2e:report` for results.

See [testing instructions](docs/testing.md) for scenarios, CI, limitations, and the next local
Supabase integration layer. Keep the manual checks for real email delivery, Turnstile, and MFA.

### Watch the browser tests

```sh
npm run test:e2e:headed
```

This opens visible browser windows and runs the desktop and mobile demo scenarios one at a time.
For an interactive test list with step inspection, use `npm run test:e2e:ui` instead. For the local
database scenarios in a visible browser, use `npm run test:integration:headed` after starting
local Supabase.

### Start the local database services

Open Docker Desktop and wait for its engine to be running, then run these commands from the project folder:

```sh
npm run supabase:start
```

This downloads any missing images and starts the local Supabase containers, including Postgres,
Auth, Studio, and the mail inbox. The first start can take several minutes. The command uses
`npx supabase`; accept the CLI installation prompt if it is not already available. It does not
start the frontend or change the hosted Supabase project.

| Task | Command |
| --- | --- |
| Show local service status | `npm run supabase:status` |
| Stop this project's local containers | `npm run supabase:stop` |
| Restart local containers after configuration changes | `npm run supabase:restart` |
| Run local backend integration tests | `npm run test:integration` |
| Watch local backend integration tests | `npm run test:integration:headed` |
| Run the fictional development frontend | `npm run dev` |
| Deliberately preview hosted production data | `npm run dev:production` |

Default development uses the demo, and integration tests configure their own Docker-backed
frontend and backend. Production preview and production builds read the hosted public settings;
none of these commands rewrites `.env.local`. A manual Docker-backed development frontend is not
provided by `npm run dev`; use the integration runner for automated database workflows.

For the integration runner's first setup, save the local credentials from your terminal:

```sh
npx supabase status -o env > supabase/.env.integration.local
```

That file is Git-ignored. Keep status output and private keys out of chat and source control.
The integration runner refuses hosted URLs and requires an empty local submissions table for
the SQL access fixtures; it never resets the database automatically. See
[local integration details](docs/testing.md#local-supabase-integration) for coverage and limits.

## Test on your phone

Install Cloudflare's tunnel tool once on Windows with `winget.exe install --id Cloudflare.cloudflared --exact`. Reopen your terminal after installing it so the new command is available.

From the project folder, run `npm run test:phone` in Git Bash or `npm.cmd run test:phone` in PowerShell. The command starts Vite in demo mode and opens a Cloudflare Quick Tunnel. If port 5180 is in use, Vite selects the next available port and the tunnel uses that port automatically.

This command uses fictional browser data, not local Docker Postgres or hosted Supabase. It has no
database-selection option. Real backend phone previews need separate configuration: the phone
must reach the backend, and the preview origin must be allowed by the registration function,
Supabase Auth, and Turnstile. The local automated integration suite remains separate.

Open the `https://…trycloudflare.com` link printed in the terminal on your phone. Anyone with the link can open the demo while it is running. Use fictional details and press Ctrl+C when you finish to stop the preview and tunnel.

## Enable Geoapify address suggestions

Create a free project at [Geoapify](https://myprojects.geoapify.com/), then add the key to `.env.local` as `VITE_GEOAPIFY_API_KEY`. Restrict the browser key to your testing and live website origins in Geoapify. For phone previews, use the current tunnel origin because it changes when you restart the tunnel.

Restart Vite or `npm run test:phone`. Open **Mailing address**, click **Search for an address**, and choose a US street address from the suggestions. Check the filled fields and enter an apartment or suite as needed. The app sends only what you type into the separate search field to Geoapify. Manual entry remains available.

For GitHub Pages, set `VITE_GEOAPIFY_API_KEY` as a repository or deployment environment variable and rebuild.

## Set up staging

1. Create a disposable Supabase project. Install the Supabase CLI, run `supabase login`, link to that staging project with `supabase link --project-ref YOUR_STAGING_REF`, and apply the migration with `supabase db push`. Run `supabase/tests/access.sql` as postgres on the empty staging database using the SQL Editor. The fixture rolls back and assumes there are no other registration records.
2. Before enabling member accounts, keep public signups disabled. Manually create approved administrator accounts with confirmed email addresses and unique passwords, and ensure TOTP MFA enrollment and verification are enabled. Add each approved account's Auth user UUID via SQL Editor.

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

## Optional member accounts

### One registration per signed-in account

A signed-in member can own one individual or household registration. A new signed-in submission
is created and linked atomically. Subsequent attempts direct the member to **My household → Update all**.
For an individual, **Add household members** expands that same registration while keeping its
submission ID, owner, existing contacts, address, and interests. New household members need the
usual consent; minors also require guardian confirmation.

Anonymous intake remains available. The administrator dashboard flags registrations sharing a
nonblank primary email as **Possible duplicate email**, ignoring case and surrounding whitespace.
It does not merge, delete, or link them automatically. Email matching alone never grants ownership.
An account already owning a registration cannot claim a second receipt or receive a second manual link.

Apply `202612220001_single_registration.sql` before deploying the matching handler and frontend.
The migration stops if existing accounts own multiple records, without changing their data.
See [the rollout and existing-data review guide](docs/single-registration-rollout.md) before changing
the hosted project. The migration and policy have been tested locally; hosted rollout still needs approval.

### Account setup and receipt linking

The member flow is available in the fictional demo. Submit a new individual or household registration with a fictional primary email, choose **Create an account**, request a code, and enter **123456**. Choose **Link my registration**, then **View and update information**. You can revisit **Member sign-in** in the footer. The demo sends no emails. It saves the signed-in fictional account and its linked records in tab storage, or device storage when **Remember this device** is checked. Unlinked demo records still reset on reload. Other demo accounts cannot see the linked record. Sign out to remove the saved demo session.

For production, accounts remain hidden unless `VITE_MEMBER_ACCOUNTS=true`. This feature does not deploy or change Supabase settings automatically. Complete the following on disposable staging before enabling it:

1. Apply all migrations, including `202612080001_member_accounts.sql`, and deploy the updated `submit-registration` Edge Function. It handles both anonymous submissions and verified owner updates. Keep its gateway JWT verification disabled as already configured; updates explicitly verify the caller with Supabase Auth and the database independently checks ownership.
2. Enable email signup in Supabase Auth for members. Existing administrator access remains restricted by `grace_private.admin_users` and MFA; a new member account gets no administrator access. Keep the existing confirmed administrator accounts and password/MFA sign-in flow.
3. Configure production SMTP, delivery limits, email OTP expiry, and Supabase Auth CAPTCHA protection with Cloudflare Turnstile. The frontend passes a fresh Turnstile token when requesting a code. Use the existing widget credentials and approved hostname. Ensure the **Magic Link** and **Confirm signup** email templates display `{{ .Token }}` as a code; this app uses code entry and does not consume emailed callback links. Test both a new email and a returning email, invalid/expired codes, and resend throttling.
4. Run `supabase/tests/access.sql` and `supabase/tests/member_access.sql` as postgres on disposable staging. Each rolls its fixtures back. The latter checks verified email plus receipt, expiry, wrong email/token, isolation, denied direct writes/admin access, owner updates, and cascading deletion. These SQL fixtures need a real Postgres/Supabase instance; `npm test` instead exercises registration validation and the Edge Function with mocked Auth, CAPTCHA, and database responses.
5. Set `VITE_MEMBER_ACCOUNTS=true` locally for staging and rebuild. Test the entire journey: submit, verify email, explicitly link, edit all form sections, save, sign out/in, and reload. Confirm the admin dashboard sees the updated record without duplicates. Verify another member cannot view, claim, or update it. Test remembering a personal device across browser restarts, temporary sign-in in a new tab, and sign-out clearing the saved session. Confirm revoked or expired sessions require another code. Verify that anonymous registration still works and that a duplicate submission under a different request ID does not obtain another record's receipt.
6. Enable the same public variable in the GitHub Pages environment only after these checks pass. Verify delivery and access on the final hostname before inviting members.

For an anonymous submission, a link requires both a secret submission receipt and a signed-in user whose confirmed email matches the primary contact email. The receipt is kept only in the submitting browser tab (session storage), expires after 24 hours, and is consumed when claimed. It is not placed in URLs. A retry of the same submission can recover the same receipt during that period. Phone-only registrations remain supported, but online ownership needs an email. Email matching alone never automatically claims old submissions.

One account owns each registration in this first version. The owner can edit all listed adults, children, interests, mailing address, and emergency contacts; the form asks for fresh consent on save. The signed-in primary contact email must match the verified account email; other adults may have different emails. Account login-email changes and ownership transfers require a separate process. Member auth sessions use separate storage from the administrator login. By default they use tab-scoped session storage; checking **Remember this device** before verifying the email code opts into persistent browser storage. Sign out on shared devices. Account deletion, login-email changes, multiple authorized adults, events, and reminders are future features.

The header account control shows a person icon, the linked primary contact's first name, and **Signed in**. It falls back to **Account** when there is no linked registration. Its options include **My household**, **Privacy notice**, and **Sign out**. The signed-in state follows members across pages, and signing out from the header also closes an open household editor. Refreshing the same tab preserves a live member session. Without **Remember this device**, closing the tab normally clears it. With the option checked, the session can be restored across browser restarts in the same browser profile. Supabase refreshes valid sessions; server expiration, revocation, or cleared browser data can require another email code. No fixed remember duration is imposed by the frontend. Sign out clears saved member tokens and the remember preference from both storage locations; it leaves administrator sessions and unrelated browser data alone. Use this option only on a personal device. Live expiry and revocation must be verified against the church’s Supabase Auth settings.

For an older submission, expired/lost receipt, or ownership transfer, the church must verify the requester and adult household authority using its approved process. A trusted database operator can then associate the **verified Auth user UUID** with the **confirmed submission UUID** in `grace_private.registration_owners`. There is deliberately no public claim-by-name/email endpoint. Deleting a submission removes its owner link and receipt, but does not delete the Auth account. Review account retention alongside registration and backup retention before launch.

### Administrator sessions and refresh

Admin sign-in uses separate tab-scoped session storage under `grace-admin`. Refreshing the page
or returning to the admin route in the same tab restores the session, validates the Auth user,
checks the administrator allowlist, and loads records only through the MFA-protected server RPC.
A password-only session still requires an authenticator code. A new tab requires separate sign-in;
explicit admin Sign out clears the saved admin session. Member Remember this device does not
persist admin access. Browser tab/session recovery can restore tab storage, so use Sign out when
finished on a shared device.

### Manually link a registration to an account

A submitted registration and an Auth user account are separate records. Without a link, approved
administrators can still see the registration, but the member cannot see or edit it in **My household**.
The app administrator dashboard lists registrations; Supabase **Authentication → Users** lists accounts.
Signing in with a matching email alone does not connect an existing registration.

Prefer **Link my registration** when the member still has the submission receipt in the original
browser tab and it has not expired. When that receipt is lost or older than 24 hours, a trusted database
operator can establish the link manually after church-approved identity and household-authority checks.
App administrator access alone does not grant permission to run this database operation.

1. Verify the requester is authorized to manage the entire registration, including other household
   members. Confirm the intended primary contact email matches their verified sign-in email; resolve
   discrepancies through the church's approved correction process before linking.
2. In Supabase **Authentication → Users**, find the correct account, confirm its email is verified,
   and copy its **User UID**.
3. Find the intended registration in `public.submissions` and verify its associated primary contact
   and household details. Copy the submission's **id**, not a household or individual member ID.
4. In Supabase **SQL Editor**, run the following as `postgres`, replacing both placeholders with
   the verified UUIDs:

   ```sql
   insert into grace_private.registration_owners (submission_id, user_id)
   values (
     'REGISTRATION_SUBMISSION_UUID',
     'VERIFIED_AUTH_USER_UUID'
   );
   ```

5. Have the member refresh **My household** and confirm the correct registration appears. The link
   permits that account to manage everyone in the registration; it does not grant administrator access.

Each registration has one owner, and each account can own one registration. If the insert reports
a duplicate key for either `submission_id` or the unique account-owner index, stop and review the
existing links. Do not overwrite or delete that link to bypass the error. Reassigning an
already-owned registration requires a separately verified ownership-transfer process. Keep a record
of the authorization and change in the church's approved restricted location, not in source control.

There is currently no **Link registration to account** action in the app administrator dashboard;
manual recovery requires trusted Supabase database access. Deleting a registration removes its link
but does not delete the Auth account.

Household/member child rows are currently rebuilt transactionally on edits; the submission ID and its owner remain stable. Before adding event attendee references, give edited people durable identities so event registrations survive household changes.
