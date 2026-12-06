# Test hygiene

Rules for tests written in a gapkit run. The `implementer` writes to them; the `test-auditor` checks them. Each rule names its objective check where one exists.

1. **Stateless and order-independent.** Each test sets up what it needs and cleans up after itself. Passing alone, in any order, and in parallel workers are all required.
   Check: run the new tests 3 times with the runner's shuffle or random-order option and its parallel option; any difference in results is a failure.
2. **No real-time waiting.** Time-dependent behaviour (timeouts, retries, debounce, expiry) uses the framework's fake timers or an injected clock, advanced explicitly.
   Check: search new and changed test files for `sleep`, `setTimeout`, `setInterval`, `waitForTimeout`, `time.sleep`, `asyncio.sleep`, and literal timeout values passed to waits.
3. **No races.** Await every async operation the assertion depends on; wait on a condition or event, never on elapsed time. Shared resources (ports, files, database rows, env vars) are unique per test or reset per test.
   Check: rule 1's repeated runs.
4. **One case, one test.** Before adding a test, look for an existing one covering the same input and behaviour; extend or reuse it.
   Check: compare new test names and inputs against tests in the same module.
5. **One mock, one place.** Reuse the repo's existing mocks, fixtures and factories. A new mock that several tests need goes in the shared fixture location, once.
   Check: search for a new mock's target among existing mocks and fixtures.
6. **Fast by default.** A unit test runs in milliseconds. Slow setup (database, browser, network stub) is shared per file or suite where the framework allows, and isolated per test through transactions or resets.
   Check: per-test durations from the runner; flag new tests far slower than their neighbours.
7. **Tests the behaviour, not the implementation.** Assert on outputs and observable effects named in the acceptance criteria, so a refactor that keeps behaviour keeps tests green.
