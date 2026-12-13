---
name: qa-ui
description: "QA a web UI locally with Playwright for visual defects - overlapping elements, overflowing or badly wrapped text, horizontal scroll - at mobile, tablet and desktop widths, plus a visual review of screenshots. Use when UI changed, when asked to QA a UI, or when gapkit:lead plans UI QA."
---

# QA: UI

`<plugin>` is the gapkit plugin root: `${CLAUDE_PLUGIN_ROOT}` (or the path your prompt names, when this file was read without substitution).

## Safety

Test **only a locally running app**. Installing Playwright or its browsers is a risky local operation: it must have been approved at Gate 1, or approved by the human now when you run standalone. When your prompt names a working directory, work there. A port already in use is a blocker: report it, and never stop a process you didn't start.

## Steps

1. **Read** your lessons file if it exists, and the repo rules for starting the app locally (`<plugin>/shared/repo-rules.md`).
2. **Start the app** with the repo's command and wait until it serves its first page.
3. **Pick the pages and states in scope**: the pages the change touched (from the diff), each in the states the change affects (empty, loading, error, filled, signed in or out). Standalone without a diff: the app's main pages.
4. **Write a Playwright script** under the run folder (`.gapkit/runs/<slug>/qa-ui/`, standalone `.gapkit/qa-ui/`). For each page and state, at each viewport:

   | Name | Width × height |
   |---|---|
   | mobile | 375 × 812 |
   | tablet | 768 × 1024 |
   | desktop | 1440 × 900 |

   - load the page and reach the state,
   - inject `<plugin>/skills/qa-ui/layout-checks.js` with `page.addScriptTag({ path })` and collect `await page.evaluate(() => window.gapkitLayoutChecks())`,
   - save a full-page screenshot named `<page>-<state>-<viewport>.png`.
5. **Run it** and collect the layout check results.
6. **Review every screenshot visually** for what the checks can't see: text wrapping mid-word or into one-word lines, misaligned columns, clipped icons, controls too small to tap on mobile, content hidden behind fixed headers. Confirm or dismiss each layout-check hit (some overlaps are intentional, like badges).
7. **Stop the app** you started.

## Findings

Each finding: severity (`must-fix` for content that's unreadable, hidden or unusable at a viewport; otherwise `nit`), the page, state and viewport, the element, and the screenshot path.

Done when every page and state in scope has layout-check results and a reviewed screenshot at all three viewports, and the app you started is stopped.

## Repo rules

Looked up per `<plugin>/shared/repo-rules.md`:

- How to start the app locally, and the services it needs. Default: ask the human.
- How to reach signed-in states (a local test account or seed command). Default: ask the human; never use real credentials.
- Extra viewports the repo targets. Default: the three above.
