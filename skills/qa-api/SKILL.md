---
name: qa-api
description: "QA an HTTP API against a local server - property-based tests from its OpenAPI spec (Schemathesis), or generated route tests - including basic security checks. Use when API routes changed, when asked to QA an API, or when gapkit:lead plans API QA."
---

# QA: API

`<plugin>` is the gapkit plugin root: `${CLAUDE_PLUGIN_ROOT}` (or the path your prompt names, when this file was read without substitution).

## Safety

Test **only a local server**: `localhost`, `127.0.0.1`, or a local container. Before the first request, confirm the base URL is local; if it isn't, stop and report. Installing a tool (Schemathesis, a test runner) is a risky local operation: it must have been approved at Gate 1, or approved by the human now when you run standalone. When your prompt names a working directory, work there. A port already in use is a blocker: report it, and never stop a process you didn't start.

## Steps

1. **Read** your lessons file if it exists, and the repo rules for starting the API locally (`<plugin>/shared/repo-rules.md`).
2. **Start the API** with the repo's command; wait until it answers a health or root request. Note the base URL.
3. **Pick the routes in scope**: the routes the change touched (from the diff), or all routes when running standalone.
4. **With an OpenAPI spec** (a file in the repo, or served by the app): run Schemathesis against the local base URL with all checks enabled, limited to the routes in scope. Check `schemathesis run --help` for the installed version's flags.
5. **Without one**: write tests for each route in scope, in the repo's test framework, under `.gapkit/runs/<slug>/qa-api/` (standalone: `.gapkit/qa-api/`):
   - valid request → documented status and shape
   - invalid input (missing fields, wrong types, oversized values) → a 4xx, never a 5xx
   - no credentials on a protected route → 401
   - another user's resource → 403 or 404
   - unexpected methods → 405 or 404
6. **Basic security checks** either way: authorization on every protected route, no stack traces or secrets in error bodies, input reflected without escaping, missing rate limits on authentication routes (report, don't load-test).
7. **Stop the API** you started.

## Findings

Each finding: severity (`must-fix` for 5xx on bad input, missing authorization, leaked internals; otherwise `nit`), the route, and a reproduction as a `curl` command against the local server. When no OpenAPI spec exists and the routes couldn't be listed, report what you skipped and why.

Done when every route in scope has been exercised with valid, invalid and unauthorized requests, and the server you started is stopped.

## Repo rules

Looked up per `<plugin>/shared/repo-rules.md`:

- How to start the API locally, and the services it needs. Default: ask the human.
- Where the OpenAPI spec lives. Default: search the repo, then the running app's usual paths (`/openapi.json`, `/docs`).
- The test framework for generated route tests. Default: the one the repo's test command uses.
