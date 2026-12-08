# Refactoring standards implementation review

Implemented the requirements in `Grace_City_Connect_Refactoring_Standards.docx` on top of the
existing uncommitted member-account work. No dependencies, architecture, schema, routes, styles,
or product features were added in this pass. No commit, push, or deployment was performed.

## Baseline and results

| Check | Before this pass | After this pass |
| --- | --- | --- |
| `npm.cmd run build` | Passed | Passed; includes `tsc --noEmit` and Vite production build |
| `npm.cmd test` | 21 passed | 23 passed |
| Prettier check | Existing configuration inspected | Passed using the existing VS Code Prettier installation |
| `git diff --check` | Existing work inspected | Passed |
| ESLint | No lint script or ESLint configuration in the project | Not run; no dependency added |

The stylesheet bundle remained `index-ePlHL9TE.css` before and after this pass. This is evidence
that the compiled styling stayed the same; it is not a substitute for responsive browser testing.

## Decisions and examples

- Applied explicit braces to first-party conditional and loop bodies, including server validation,
  scripts, and tests. Existing early returns and error conditions retain their order.
- Kept effects, event types, dependency arrays, listener cleanup, and focus behavior in place.
- Kept small field updates inline; extracted only multi-step address-search handlers.
- Did not add shared hooks, new runtime components, dependencies, or new database migrations.
- Added concise, persistent project instructions in the root `AGENTS.md`, preserving the supplied
  project-context instructions.

### Account menu

Before:

```tsx
const [isOpen, setIsOpen] = useState(false)
const [error, setError] = useState('')
// In JSX:
onClick={() => setIsOpen(!isOpen)}
```

After:

```tsx
const [isMenuOpen, setIsMenuOpen] = useState(false)
const [signOutError, setSignOutError] = useState('')

function toggleMenu() {
  setIsMenuOpen((previous) => !previous)
}
// In JSX:
onClick={toggleMenu}
```

The refs are now `menuContainerRef` and `menuButtonRef`. The same-file SVG component is
`AccountIcon`. `displayName` and `accountLabel` name rendering decisions. A DOM type guard replaces
the outside-click target assertion. Escape still closes the menu and restores button focus;
outside-click and hash-change listener cleanup remain intact. Existing wording is preserved.

### Address search and control flow

Address query changes, Enter-key handling, and suggestion selection now use
`handleQueryChange`, `handleSearchKeyDown`, and `selectAddress`. Request debounce, abort cleanup,
messages, and selected-address behavior retain their existing implementation.

```ts
// Before
if (!configured) throw new Error('Registration is currently offline.')

// After
if (!configured) {
  throw new Error('Registration is currently offline.')
}
```

## Files changed in this pass

This list describes this standards pass, not every file already modified by prior feature work.

| Area | Files | Change |
| --- | --- | --- |
| Project guidance | `AGENTS.md`, `README.md` | Persist standards and reference them from development guidance |
| Menu | `src/AccountMenu.tsx` | Specific state/ref/icon names, functional toggle, derived labels, guarded outside target, braces |
| Admin | `src/admin.tsx`, `src/admin/Dashboard.tsx`, `src/admin/export.ts`, `src/admin/records.ts` | Clear admin busy/action naming and explicit control-flow braces |
| Member screens | `src/member.tsx`, `src/MemberEditor.tsx`, `src/HouseholdCards.tsx` | Explicit braces; retain existing handlers and component structure |
| Session/storage | `src/memberSession.ts`, `src/memberStorage.ts`, `src/demoAccount.ts`, `src/storage.ts` | Explicit braces without changing persistence or session rules |
| Registration | `src/registration.tsx`, `src/registration/AddressSuggestions.tsx`, `src/registration/geoapifyAddress.ts`, `src/registration/steps.ts`, `src/registration/updatePerson.ts`, `src/registration/Verification.tsx` | Named address handlers, specific search/widget names, braces |
| Server | `supabase/functions/_shared/validate.ts`, `supabase/functions/submit-registration/index.ts` | Explicit braces; retain validation and authorization behavior |
| Scripts | `scripts/test-phone.mjs` | Explicit braces |
| Existing tests | `tests/member-handler.test.mjs`, `tests/validation.test.mjs` | Explicit braces |
| New regression coverage | `tests/member-session.test.mjs` | Exercise the real member sign-out operation with mocked Auth/storage |
| Review report | `docs/refactoring-review.md` | This report |

## Verification details and remaining review

- Successful sign-out now has a regression check for the local Auth scope, storage cleanup, and
  the signed-out event consumed by the account UI.
- Failed sign-out now has a regression check for the existing error message and retention of the
  current session when Auth reports an error.
- Existing tests still cover server ownership checks, invalid CAPTCHA, receipt behavior,
  temporary/persistent storage, household edit preservation, guardian consent, and required Other
  ministry descriptions.
- These tests use mocked Auth/database responses. Live email delivery, Supabase/Postgres access
  fixtures, and production configuration were not exercised in this readability pass.
- Browser interaction and responsive-layout checks were not rerun. Manually recheck the menu
  toggle, outside click, Escape/focus return, route changes, household carousel/editing, and ministry
  Other before commit. An earlier browser preview could not reach the local server.
- No lint script is present. A future lint setup would require a separately approved dependency
  change; it is not necessary to review this refactor.

Commands used for final verification:

```powershell
npm.cmd run build
npm.cmd test
node C:\Users\paulf\.vscode\extensions\esbenp.prettier-vscode-12.4.0\node_modules\prettier\bin\prettier.cjs --check src supabase/functions scripts tests
git diff --check
```

Owner review is still required before any commit or deployment. All edits remain uncommitted.
