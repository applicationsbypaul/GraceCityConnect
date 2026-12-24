# Grace City Connect Project Completion Plan

Prepared for Paul Ford on December 21, 2026.

Finish and verify household registration, member accounts, and administrator access before inviting church members. Then add events and household attendee signup, followed by calendar features and reminders. Keep one Supabase project during setup and use fictional information until the launch checks pass.

## Current progress

Updated December 23, 2026. The implementation branch was committed and merged to master.
The hosted single-registration migration was applied after the redundant individual test
registration was removed and a read-only query confirmed no duplicate owner groups. The unique
ownership index was confirmed, and the updated `submit-registration` Edge Function was deployed.

Paul manually verified the following against hosted Supabase using the local production preview:

- Existing household edits save and appear in the administrator dashboard.
- An existing member is directed to My household instead of creating another registration.
- Anonymous registration can be explicitly linked after email sign-in.
- A new registration submitted while signed in links automatically and appears in My household.
- An individual registration expands into a two-person household without leaving another individual
  registration behind. The administrator dashboard shows five people, two households, zero
  individual registrations, and two submissions across the two test accounts.
- Administrator refresh preserves access; explicit sign-out followed by refresh requires sign-in.

Earlier manual checks covered email-code delivery, remembered sign-in, separate adult emails,
single-person edits, adding a minor, and account isolation. Personal Gmail SMTP and both code
email templates work for testing; production delivery arrangements still need review.

Automated verification passed: 50 unit tests, 22 desktop/mobile demo browser tests, nine local
integration browser tests, both SQL access fixtures, the production build, and browser-test
TypeScript checking. The integration suite includes real local administrator MFA, refresh,
separate-tab isolation, sign-out, and revoked access. See [testing instructions](testing.md)
for test boundaries. CI is configured; its GitHub run status has not been verified here.

The emergency-contact prefill fix, duplicate-email admin flags, one-registration policy, and
individual-to-household conversion are implemented. Local automated results and hosted manual
observations do not replace remaining CAPTCHA, delivery-limit, and failure-path checks.

Next work is frontend hosting, church-approved privacy and retention settings, production email
review, and backup restoration preparation. No public frontend deployment has been completed in
this rollout. Administrator Auth-account deletion remains separate future work.

## Completed setup and existing features

- Supabase project created using standard Postgres.
- All four migrations applied to hosted Supabase, as reported and checked during setup:
  - `supabase/migrations/202611130001_grace_city.sql`
  - `supabase/migrations/202611140001_emergency_contacts.sql`
  - `supabase/migrations/202612080001_member_accounts.sql`
  - `supabase/migrations/202612220001_single_registration.sql`
- Database access tests run in SQL Editor. Paul reported success after the duplicate-email fixture in `supabase/tests/member_access.sql` was corrected. Both test scripts roll back their temporary fixtures.
- Supabase URL, publishable key, and Turnstile site key entered in local configuration.
- Turnstile widget created for local testing; its secret key saved in Supabase.
- Local member sign-in option located. Verify that `VITE_MEMBER_ACCOUNTS=true` remains in the local environment.
- Existing app supports individual and household registration, ministry interests, emergency contacts, household person cards, and editing one person or the whole registration.
- Member flow supports email codes, optional Remember this device, account menu, and receipt-based linking to a registration.
- Primary contact email now uses the signed-in email and is read-only. Backend checks reject a mismatch; other adult household members can have their own email or leave it blank.
- Current automated baseline: 50 unit tests, 22 demo browser tests, nine local integration tests, both SQL access fixtures, production build, and browser-test type checking passed.

## Milestone 1 Complete the working backend

### 1 Create the application administrator account

- In Supabase Authentication, create an email and password user with a confirmed email.
- Save the password privately in a password manager.
- Copy the user's Auth UUID and add it to the administrator allowlist using SQL Editor:

```sql
insert into grace_private.admin_users(user_id)
values ('REPLACE_WITH_CONFIRMED_AUTH_USER_UUID');
```

- Open the app's Admin sign-in page, sign in, and enroll an authenticator when prompted.
- Verify that the approved administrator can open the dashboard after MFA verification.
- Verify that an ordinary member and a password-only session cannot access administrator records.

The Supabase dashboard login and the app administrator login are separate. An app member does not become an administrator simply by registering.

### 2 Verify configuration and deploy the registration function

Verify these local public settings without copying secret keys into the frontend:

| Setting | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Current project API URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Public browser key |
| `VITE_TURNSTILE_SITE_KEY` | Public widget key |
| `VITE_PRIVACY_EMAIL` | Monitored corrections and deletion contact |
| `VITE_RETENTION_DAYS` | Positive whole number describing approved retention |
| `VITE_DEMO_MODE=false` | Use the configured backend |
| `VITE_MEMBER_ACCOUNTS=true` | Show member account features |

Verify these Supabase Edge Function secrets:

| Secret | Required value |
| --- | --- |
| `TURNSTILE_SECRET_KEY` | Private secret from the matching Turnstile widget |
| `REGISTRATION_ORIGIN` | `http://localhost:5173` for the current local test, without a trailing slash |
| `REGISTRATION_DEDUPE_SECRET` | Separate random secret of at least 32 characters |

All three secret names were visible in the dashboard; deployed registration now works. Secret values are intentionally not recorded here. Check the actual frontend port when changing the origin.

- Deploy the repository's `submit-registration` Edge Function, including its shared model and validation imports.
- Preserve the repository setting `verify_jwt=false`; the function explicitly verifies authenticated writes and verifies Turnstile for submissions.
- Test a fictional anonymous submission and confirm it appears once in the administrator dashboard.
- Test a signed-in submission and confirm the primary email rule is enforced.
- Verify failed CAPTCHA, unauthorized updates, retries, and expired sessions produce understandable errors.

Completion means a real request reaches the deployed function and the resulting database record can be read through authorized app access. Deployment and a successful registration have now been confirmed.

### 3 Complete real member email sign-in

- Enable email signup for members in Supabase Auth.
- Configure a production-capable SMTP provider and verify the sender and delivery limits before public use.
- Configure Supabase Auth CAPTCHA with the Turnstile secret. This is a separate setting from the Edge Function secret.
- Ensure Magic Link and Confirm signup email templates display `{{ .Token }}` because the app expects a code.
- Review code expiry and resend limits.
- Test a new account, returning account, wrong code, expired code, and resend behavior.
- Test temporary sign-in, remembered sign-in across browser restarts, and sign-out.
- Confirm registration linking works using the same verified primary email and the submission receipt in the same browser tab.

Email matching alone does not claim old registrations. Anonymous submissions require explicit receipt-based linking after sign-in. New submissions created while signed in link automatically; both paths have been manually verified against hosted Supabase.

## Milestone 2 Verify and launch registration

### 4 Add browser scenario tests

Add Playwright without replacing the existing unit and handler tests. Start with a small suite covering:

- Individual and household registration, including a minor.
- Required text for Other ministry interests, with no text requirement for Other relationship.
- Primary email locking and independent adult household emails.
- Receipt linking, household cards, single-person updates, and Update all.
- Account isolation and denied administrator access for ordinary members.
- Remember this device and sign-out behavior.

Use the fictional demo for repeatable interface tests. Verify real Auth, database permissions, and Turnstile in a separate integration environment; demo tests alone cannot establish backend security or email delivery. Do not run destructive fixtures against church records. Add automated pull-request checks for tests and build, with browser tests once configured.

### 5 Prepare hosting and operations

- Choose the frontend host. The repository already documents a GitHub Pages deployment path; review its workflow before selecting another host.
- Configure the host's public environment variables and build the app.
- Add the final hostname to Turnstile and configure Supabase Auth site and redirect URLs as applicable.
- Set the backend origin to the final website origin. The current handler allows one configured origin, so plan local and live testing accordingly.
- Confirm the church-approved privacy email and retention policy; replace testing placeholders.
- Establish database backups and perform a restore rehearsal. Record how to restore database data, Auth accounts, configuration, functions, and any uploaded files.
- Document that retention days currently displays a policy and does not automatically purge records.
- Review pending code changes and commit only with Paul's approval. Deploy only with approval.

We will keep one Supabase project for setup. Before testing destructive changes after launch, provision a separate development environment. Database migrations restore structure; they are not a replacement for data backups.

### 6 Public launch checklist

- Test the final HTTPS site on desktop and mobile using fictional information.
- Complete registration, email verification, linking, editing, and administrator review end to end.
- Confirm MFA, member isolation, CAPTCHA failures, duplicate handling, and sign-out.
- Check search, ministry reporting, Other descriptions, CSV export, and deletion with test records.
- Remove test records through approved operations and confirm backups and support ownership.
- Invite a small church pilot group, resolve issues, then share more broadly.

## Milestone 3 Add events and attendance

Before event registrations reference people, introduce durable person IDs. Household edits currently rebuild child records; event attendance must stay connected when someone updates a name or contact information.

1. Agree on the first event fields: title, description, date and time, location, signup deadline, and optional capacity.
2. Add migrations for events and attendee registrations, with explicit permissions for members and administrators.
3. Let administrators create, edit, publish, and cancel events.
4. Build an events page and let a member register themselves or selected household members.
5. Prevent duplicate attendance and handle capacity checks transactionally. Decide whether guests and waitlists are needed for the first release.
6. Add an optional upcoming-event popup with a dismiss control and a frequency rule so it does not appear on every visit.
7. Add administrator attendee lists and exports. Test cancellations, isolation, capacity, and household edits.

Done means a published event can accept the correct household attendees, preserve those links after profile edits, and show administrators an accurate attendee list.

## Milestone 4 Add calendars and reminders

- Start with downloadable calendar entries, then consider a calendar view or subscription feed.
- Store event time zones and verify daylight saving behavior.
- Agree on reminder timing, notification consent, and unsubscribe preferences.
- Add a scheduled delivery service with retry handling and duplicate-send prevention.
- Test event changes and cancellation notices before sending real reminders.

Keep SMS, multiple authorized adults per household, and account email changes as separate scope decisions unless needed sooner.

## Next session

1. Confirm the church-approved privacy contact and retention period, and review production email delivery.
2. Review the existing GitHub Pages workflow and choose the frontend host before deployment.
3. Prepare backups and rehearse restoration; migrations alone do not restore member data or Auth accounts.
4. Configure the final hostname in Turnstile, Supabase Auth, and the registration function origin.
5. Deploy the matching frontend with approval, then complete HTTPS desktop/mobile launch checks,
   including CAPTCHA, delivery limits, error paths, access denial, and the remaining admin tools.
6. Review and remove disposable test records through approved operations before inviting the pilot group.

Development defaults to fictional demo data with `npm run dev`. Use `npm run dev:production`
for the hosted backend preview and `npm run test:integration` for the Docker-backed automated
suite. `npm run test:phone` is a demo-only phone preview, with no database writes. Restart local
services with `npm run supabase:restart`.

No passwords, private keys, or live member information belong in this document or in source control.
