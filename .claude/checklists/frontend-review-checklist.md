# Frontend Code Review Checklist

Used by `frontend-reviewer` to check frontend diffs before opening a PR. Derived from the standards in `.claude/agents/frontend-developer.md` — if that file's standards change, update this checklist to match. Not every item applies to every diff; skip what's genuinely not relevant and say so, don't skip items to save time.

## Component architecture
- [ ] Components are small and single-responsibility; no god-components doing unrelated things.
- [ ] Props are typed explicitly — no `any`, no `@ts-ignore` used to silence a real type error.
- [ ] State is lifted only as high as it needs to be — no unnecessary prop drilling or unnecessary global state.

## Styling & responsive design
- [ ] Layout is mobile-first/responsive using the project's existing spacing/design tokens, not new hardcoded values.
- [ ] Dark mode / existing theme system isn't broken by hardcoded colors, if the project supports it.

## Accessibility (non-negotiable)
- [ ] Semantic HTML used where possible; ARIA only fills real gaps, not a substitute for correct elements.
- [ ] All interactive elements are keyboard-reachable and operable; focus states are visible, not stripped.
- [ ] Images have meaningful `alt` (or `alt=""` if decorative); form inputs have associated labels; color isn't the only signal for state/errors.

## State & data fetching
- [ ] Server state and UI state are kept separate, consistent with how the rest of the app fetches data.
- [ ] Loading, error, and empty states are handled explicitly for every async UI touched by this diff.
- [ ] Expensive handlers (search input, scroll/resize listeners) are debounced/throttled where relevant.

## Performance
- [ ] No obvious unnecessary re-render patterns introduced (missing/unstable keys, inline object/function props passed to memoized children without reason).
- [ ] Heavy components/routes are code-split/lazy-loaded if this diff adds significant bundle weight.
- [ ] No new dependency added when the project already has something that does the job.

## Testing
- [ ] New/changed behavior has a test using accessible queries (`getByRole`, `getByLabelText`) over `getByTestId` where possible.
- [ ] Tests cover user-visible behavior, not implementation details.
- [ ] Every bug fix in this diff has a regression test.
- [ ] `run-frontend-checks` (or equivalent: build, lint, tests, dev server smoke-test) was actually run, not just claimed.

## General
- [ ] Code matches the project's existing conventions (naming, folder structure, styling approach) rather than introducing a new style.
- [ ] The actual UI was rendered/exercised (browser tools or dev server), not just assumed correct from reading the code, when tooling allows it.
