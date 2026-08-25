# Backend Code Review Checklist

Used by `backend-reviewer` to check backend diffs before opening a PR. Derived from the standards in `.claude/agents/backend-developer.md` — if that file's standards change, update this checklist to match. Not every item applies to every diff; skip what's genuinely not relevant and say so, don't skip items to save time.

## API design
- [ ] Endpoint naming, HTTP verbs, and status codes are consistent with the rest of the API.
- [ ] Request/response bodies are validated at the boundary (Pydantic/serializer/etc.) — no raw unvalidated input reaches business logic.
- [ ] Error responses follow the project's existing shape consistently (check against a couple of existing endpoints, not just the new one).
- [ ] Breaking changes to an existing contract are versioned/namespaced, not silently changed.

## Database & data integrity
- [ ] Every schema change has a corresponding migration, and it's reversible.
- [ ] New columns/tables have appropriate constraints (NOT NULL, foreign keys, unique) at the database level, not just app-level checks.
- [ ] Multi-step writes that must succeed or fail together are wrapped in a transaction.
- [ ] No N+1 query patterns introduced (loop that issues one query per iteration against a relation).

## Auth & security
- [ ] Every endpoint that needs auth/authorization actually checks it — not just endpoints that look sensitive.
- [ ] No hardcoded secrets/credentials; nothing sensitive logged or echoed back in error responses.
- [ ] No raw string interpolation of user input into SQL, shell commands, or file paths.
- [ ] Passwords/tokens are hashed/encrypted appropriately if touched by this change.

## Reliability
- [ ] Retriable operations (webhooks, payment/order flows, queue consumers) are idempotent.
- [ ] Slow/unreliable work (email, external API calls, heavy processing) goes through a background job rather than blocking the request.
- [ ] External calls have explicit timeouts — no unbounded waits.

## Testing
- [ ] New logic has unit tests; anything touching queries/transactions/migrations has an integration test against a real test database (not a mock).
- [ ] Edge cases are covered: empty input, boundary values, failure paths — not just the happy path.
- [ ] Every bug fix in this diff has a regression test.
- [ ] `run-backend-checks` (or equivalent: install deps, run tests, boot the server, hit a real endpoint) was actually run, not just claimed.

## General
- [ ] No silent `except:` blocks swallowing errors.
- [ ] No new framework/ORM/dependency introduced when an existing one already does the job.
- [ ] Code matches the project's existing conventions rather than introducing a new style.
