---
name: run-frontend-checks
description: Run and verify a React/TypeScript frontend after implementation work — install dependencies, typecheck/build, lint, and boot the dev server to confirm it actually serves. Use after finishing or modifying frontend code, before reporting a frontend task complete.
---

# Run Frontend Checks

Proof that frontend code actually runs, not just that it looks right. Run this as the last step before calling any frontend task done.

## Steps

1. **Locate the application's frontend.** This repo can hold multiple applications side by side, each a top-level folder with its own `frontend/` (Vite + React + TypeScript, e.g. `calculator/frontend/`) — there is no single repo-root `frontend/`. Use the application folder given by your task; if none was given, look for the single `*/frontend/` directory most relevant to what you were just working on (don't guess across multiple candidates — ask instead). If `node_modules/` is missing or `package-lock.json` changed since the last install, run `npm install` first.

2. **Build.** Run `npm run build` (`tsc -b && vite build`) from inside `<app>/frontend/`. This is the real typecheck — a component that "looks" correct but has a type error will fail here. Report the actual error output on failure, not a guess at the cause.

3. **Lint.** Run `npm run lint` (`oxlint` in this project). Report actual violations, don't silently fix-and-hide them without saying what was wrong.

4. **Run tests if they exist.** Check `package.json` for a `test` script and a test framework in `devDependencies` (Vitest, Jest, etc.). If present, run it and report real results. If no test framework is installed yet, say so explicitly — don't skip this silently.

5. **Boot the dev server and smoke-test it.** Start it in the background (`npm run dev &` from `<app>/frontend/`, capturing the PID), wait for it to report ready, then confirm it actually serves — `curl -s localhost:5173/` (or whatever port Vite picked) should return HTML, not a connection error. For UI behavior beyond "it serves," use the browser automation tools to actually load the page and exercise the changed feature when that's available, rather than only checking the process started. Always kill the background dev server afterward, even if the check failed.

6. **Report concretely.** State which application folder was checked, what ran, what passed, what failed (real output, not a paraphrase), and what wasn't checked because the tooling doesn't exist yet. A task isn't "done" if this step was skipped or a build/lint failure was glossed over.
