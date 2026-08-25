---
name: run-backend-checks
description: Run and verify the Python backend after implementation work — sync dependencies, run the test suite, and boot the server to smoke-test it actually starts and serves. Use after finishing or modifying backend code, before reporting a backend task complete.
---

# Run Backend Checks

Proof that backend code actually works, not just that it typechecks. Run this as the last step before calling any backend task done.

## Steps

1. **Locate the backend and its environment.** In this project that's `backend/` with a `venv/` and `requirements.txt`. If `venv/` doesn't exist yet, create it (`python3 -m venv backend/venv`) before continuing. Activate it for every command below (or call the venv's `python`/`pip` binaries directly, e.g. `backend/venv/bin/python`).

2. **Sync dependencies.** `pip install -r requirements.txt` inside the venv. If this fails, stop and report the failure — nothing else below is trustworthy until dependencies install cleanly.

3. **Run the test suite.** Look for `pytest` in `requirements.txt`/a `tests/` directory. If tests exist, run `pytest` and report the real pass/fail output — don't summarize a failure as a pass. If no test framework or test files exist yet, say so explicitly rather than silently skipping this step.

4. **Run static checks if configured.** If `ruff`, `flake8`, or `mypy` are present in `requirements.txt` or a config file (`pyproject.toml`, `setup.cfg`, `mypy.ini`), run them. If none are configured, don't invent a dependency on the spot — just note that no lint/typecheck tooling is set up.

5. **Boot the server and smoke-test it.** Start it in the background (e.g. `uvicorn main:app --port 8000 &` from `backend/`, capturing the PID), wait briefly for startup, then hit a real endpoint with `curl` (not just the process exit code) to confirm it responds as expected — e.g. `curl -s -X POST localhost:8000/api/calculate -H 'Content-Type: application/json' -d '{"operand1":2,"operand2":2,"operator":"+"}'` for this project's calculator API, or whatever endpoint is relevant to the task at hand. Always kill the background server process afterward, even if the curl check failed — don't leave it running.

6. **Report concretely.** State what ran, what passed, what failed (with the actual error output, not a paraphrase), and what wasn't checked because the tooling doesn't exist yet. A task isn't "done" if this step was skipped or its failures were glossed over.
