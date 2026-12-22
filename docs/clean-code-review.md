# Clean Code review

Applied the practical principles associated with Robert C. Martin's *Clean Code*: meaningful
names, focused responsibilities, consistent abstraction levels, minimal duplication, and comments
that explain non-obvious decisions. These are review guidelines, not a claim of formal certification
or a rigid function-length limit.

## Changes

| Files | Purpose |
| --- | --- |
| `src/member.tsx`, `src/memberOperations.ts` | Move sign-in, registration loading, identity refresh, and account-linking operations out of the rendering component. Keep UI state and event handlers in the screen. |
| `src/admin.tsx`, `src/admin/Dashboard.tsx` | Clarify authentication stages, authenticator state, and registration/person iteration names. |
| `src/HouseholdCards.tsx` | Share one carousel measurement calculation between paging and scrolling. |
| `supabase/functions/_shared/validate.ts` | Replace vague helper and data names with `readPerson`, `readText`, `readInterests`, `registrationData`, and similar domain names. |
| `supabase/functions/submit-registration/index.ts` | Name the request handler and extract update-owner and challenge verification into focused functions. |
| `tests/member-operations.test.mjs` | Check demo account isolation, email verification, remembered-device selection, claim failures, and live API request arguments. |
| `AGENTS.md` | Persist the principles and the policy to comment only where context is needed. |

For example, the member screen's sign-in handler now calls
`verifyMemberSignIn(email, code, rememberDevice)` instead of mixing storage selection, demo logic,
and Auth requests into the event handler. The server's main handler reads as a sequence of named
steps such as `verifyUpdateOwner` and `verifySubmissionChallenge`.

Reviewed the remaining first-party components, session/storage utilities, scripts, and tests.
Existing focused components did not need restructuring. Kept comments about browser storage
failure, auth callback ordering, security checks, and safe receipt retries because the reason for
those decisions is not apparent from syntax alone. Avoided adding explanatory comments where a
name or small function was sufficient.

## Verification

- Baseline: `npm.cmd test` passed 23 tests; `npm.cmd run build` passed.
- After refactoring: `npm.cmd test` passed 27 tests; `npm.cmd run build` passed, including TypeScript.
- Prettier checks pass with the existing configuration and installed formatter.
- `git diff --check` passes.
- Styling, routes, dependencies, SQL migrations, data validation rules, and authorization checks
  were preserved. The compiled CSS bundle retains the baseline hash `index-ePlHL9TE.css`.
- Live Auth/database calls and responsive browser interaction were not rerun; automated API tests
  use mocks. No lint script is configured in this repository.

All changes remain uncommitted for owner review.
