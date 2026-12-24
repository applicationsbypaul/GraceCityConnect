# Testing Grace City Connect

## Run the checks

From the project folder, install dependencies and the test browser once:

```sh
npm ci
npm run test:e2e:install
```

Then run:

```sh
npm test
npm run build
npm run test:e2e:types
npm run test:e2e
```

Use `npm.cmd` instead of `npm` if PowerShell blocks the npm script. The browser tests start and
stop their own Vite demo server at `http://127.0.0.1:5185`. Your normal development server on
port 5173 can stay running. If 5185 is occupied, stop the other test server before retrying;
the runner deliberately refuses to reuse an unknown server. Use the npm scripts rather than
invoking Playwright directly so the isolated server is started and stopped automatically.

The browser installer uses a project-local cache under `node_modules/.cache/ms-playwright` so
installation and test runs use the same location across shells. Reinstall the browser after a
Playwright upgrade or after deleting `node_modules`.

## Browser scenarios

The Playwright suite runs on desktop Chromium and a mobile Chromium viewport. Each test starts
with a fresh browser context and creates fictional information through the interface.

- Individual registration, phone input, required Other interest descriptions, and consent.
- Household registration with independent adult emails and a minor without personal contact fields.
- Explicit receipt linking and rejection of a receipt claim from the wrong demo account.
- Single-person editing without changing the other members, plus persistence after refresh.
- Read-only verified primary email while another adult's email stays editable.
- Update all, adding a minor, guardian consent, and inherited shared emergency contact.
- Emergency-contact prefill when switching to shared mode, preservation of individual contacts,
  and retention of an edited shared draft when switching back and forth.
- Temporary and remembered sessions across refreshes and separate tabs, sign-out, and demo account isolation.
- A fictional registration appearing in the demo administrator dashboard.
- One registration per signed-in account, individual expansion, and anonymous duplicate-email flags.

The demo intentionally offers an administrator dashboard without real credentials. These tests do
not prove live administrator authentication, MFA, database permissions, email delivery, CAPTCHA,
or persistence across an actual browser restart. Keep the existing handler and SQL access tests
and the hosted manual checks for those responsibilities.

## Safety and test reports

The runner forces demo mode and overrides Supabase, Turnstile, Geoapify, privacy, and retention
settings for its own process. It does not edit `.env.local`. Browser requests outside the test
origin are blocked and fail the test; the Google Fonts stylesheet receives an empty local
response so tests do not depend on an external font service. No hosted registrations are created
or deleted, and no real emails are sent.

To run a smaller selection or inspect a failure:

```sh
npm run test:e2e -- --project=chromium
npm run test:e2e -- emergency-contacts
npm run test:e2e:ui
npm run test:e2e:headed
npm run test:e2e:report
```

Failure screenshots and traces go to `test-results/`; the HTML report goes to
`playwright-report/`. Both are ignored by Git. Treat reports from any future live integration
suite as sensitive because screenshots and traces can contain account or registration information.

`npm run test:e2e:headed` opens visible browser windows and runs one test at a time.
Use `npm run test:e2e:ui` for the interactive test list, results, and step inspection.
For visible local Supabase scenarios, run `npm run test:integration:headed` with the local stack running.

`.github/workflows/checks.yml` runs unit tests, production build, browser-test type checking,
and both Playwright projects on pull requests or manual dispatch. It uploads reports for seven days
and does not deploy the app.

## Local Supabase integration

Docker and the local Supabase API, Studio, and Mailpit inbox are running. The integration runner
and the browser scenarios run against the local stack. Both SQL access
fixtures passed, and cleanup left no test registrations, accounts, or captured test emails. Docker's named pipe is unavailable to this tool session, so start the stack
and export its configuration from your own terminal:

```sh
npm run supabase:start
npx supabase status -o env > supabase/.env.integration.local
npm run test:integration
```

Docker Desktop must be running first. Use `npm run supabase:status` to inspect local services
and `npm run supabase:stop` to stop this project's containers. These commands manage local
Supabase; they do not start Docker Desktop itself or the frontend. Use
`npm run test:integration:headed` to watch the integration scenarios in a browser.

The credentials file is Git-ignored. Never paste it into chat or commit it. The runner reads only
that file, rejects hosted endpoints, and requires the dedicated local API on port 54321 and the
local Postgres database on port 54322. It does not use `.env.local`, link a remote project,
reset a database, or apply migrations automatically. Starting the local stack should apply the
repository migrations; if it does not, investigate the local migration state before testing.

Before the browser scenarios, the runner executes both SQL access fixtures against an empty
local submissions table. It refuses to proceed if submissions already exist rather than deleting
them. Fixtures roll back. Browser tests use unique fictional emails and clean up only their own
registrations, Auth accounts, and captured emails. They never clear the whole mailbox.

The integration scenarios cover:

- A real registration saved through the handler, verified local Auth session, receipt linking,
  person update, browser refresh, and confirmation directly in Postgres.
- A different real account being denied receipt claiming, access to protected tables and admin
  RPCs, and updates to a known registration; the browser also shows the separate admin login.
- Rejected CAPTCHA verification preventing a write.

Additional policy scenarios cover concurrent signed-in creation, idempotent retries, individual
expansion with a stable submission ID, second-receipt denial, unique-index enforcement,
anonymous request-ID collision protection, and a rollback-only simulation of legacy duplicate
owners stopping the migration. Apply all migrations to the disposable local stack before running
these tests; see [the policy rollout guide](single-registration-rollout.md).

### Integration boundaries

The runner starts an isolated frontend on port 5186 and a loopback-only test adapter on port 54325.
The adapter executes the repository's actual registration handler under Node with TypeScript
transpilation and forwards Auth and database calls to local Supabase. It does not exercise the
Deno Edge Runtime or the deployed gateway. Cloudflare verification and its browser widget are
controlled test doubles confined to the test runner; production code has no test bypass.

The local stack currently uses its default link email templates. The suite requests real email
through the app, reads it from Mailpit on port 54324, verifies its token through real local Auth,
and restores that verified session into the browser using API authentication setup. It does not
claim to test the real email-code input path. That input path is covered in the demo suite and
has been manually checked against hosted Supabase. Add custom local code templates and direct
code-entry scenarios later if desired.

Hosted administrator MFA configuration, real Cloudflare checks, SMTP delivery, gateway behavior,
and browser-restart persistence still need the hosted manual checks. The integration command
is separate from the demo CI job and has not yet been added to CI. Its traces are disabled to
avoid persisting live local session tokens; failure screenshots still need careful handling.

References: [Playwright](https://playwright.dev/docs/intro),
[Supabase local development](https://supabase.com/docs/guides/local-development),
and [testing Supabase Auth flows](https://supabase.com/docs/guides/auth/testing-auth-flows).

## Administrator refresh regression

Local TOTP enrollment and verification are enabled in `supabase/config.toml`. If the stack was
started before this setting changed, restart it with `npm run supabase:restart`
before running the administrator tests.

The new local integration tests create disposable authorized admins, enroll a real authenticator,
complete MFA, refresh the dashboard, check separate-tab isolation, and verify explicit sign-out.
They also remove the administrator allowlist entry and check that refresh cannot restore access.
Unit tests cover missing sessions, invalid users, password-only sessions, and denied server reads.
Both administrator scenarios passed against the restarted local stack, along with all seven
registration integration scenarios and both SQL access-check scripts.

Development commands are now explicit: `npm run dev` uses fictional demo data;
`npm run dev:production` deliberately uses hosted settings; `npm run test:integration` uses Docker.
Production configuration files are preserved and ignored by Git.
