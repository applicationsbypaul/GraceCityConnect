# Grace City Connect

You are operating in the context of a wider project called Grace City Connect. This project uses
custom instructions, capabilities and data to optimize ChatGPT for a more narrow set of tasks.

## Readability and maintainability

- Inspect existing conventions, scripts, and working-tree changes before editing. Preserve all
  existing user work. Do not modify vendor or generated files.
- Prefer descriptive names and natural `is`, `has`, `can`, or `should` boolean names. Use specific
  names for refs, actions, and errors when their purpose would otherwise be unclear.
- Use named handlers for nontrivial events and async actions. Simple field updates and callbacks
  can stay inline. Keep JSX focused on rendering; name complex conditions and operations.
- Use explicit braces for control flow, logical whitespace, strong TypeScript types, and the
  existing Prettier settings. Avoid unnecessary `any` and unsafe assertions.
- Use functional state updates when the next value depends on the previous value. Preserve
  effect dependencies, cleanup, focus behavior, and accessibility.
- Default component order: imports; types/constants; component; hooks/state/refs; effects;
  handlers; derived values; conditional returns; JSX; supporting components. Adapt when clearer.
  Always keep hooks unconditional and before early returns.
- Keep components cohesive. Extract components or reusable hooks only when it improves clarity;
  do not require abstractions or handlers for every trivial expression.
- Favor Clean Code principles: one clear responsibility per function, consistent abstraction levels,
  meaningful names, and minimal duplication. Treat these as judgment calls, not line-count rules.
- Remove genuinely unused code. Add comments only for non-obvious constraints, security decisions,
  browser limitations, or intentional recovery. Improve names or structure before explaining code;
  omit narration, redundant comments, and commented-out code.

## Refactoring safeguards and verification

- Readability refactors must preserve behavior, UI, styling, routes, auth, authorization, schema,
  validation, error handling, and household/ministry-interest workflows.
- Do not add dependencies or introduce architectural changes without owner approval. Avoid
  unrelated formatting churn and do not discard existing changes.
- Establish a baseline with existing validation scripts. Run `npm test` and `npm run build`
  (the build includes TypeScript checking). Use additional lint/format checks when available;
  report missing or blocked checks rather than claiming they passed.
- Review the final diff. Report changed files, key decisions, representative before/after
  examples, commands/results, and remaining risks or review items.
- Owner approval is required before committing, pushing, or deploying. Leave work uncommitted
  unless that approval has already been given.
