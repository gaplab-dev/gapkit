# Research mode

From a question to a cited report. No code. Shared rules live in `<plugin>/shared/`.

1. **Context**: a light pass to learn what is already known: existing tickets, docs, prior reports in `.gapkit/runs/`.
2. **Grill**: invoke `gapkit:grill`, focused on four things: the exact question, how deep to go, what form the answer takes, and who will read it.
3. **Split** the question into at most six sub-questions that can be answered independently. Route each per `routing.md`: `researcher` on sonnet/medium, or opus/medium when it needs heavy reasoning or a wide sweep.
4. **Gate 1**: show the sub-questions with their routing, the sources you expect to use, and the cost estimate. Wait for approval.
5. **Run** the Workflow tool with `scriptPath: "<plugin>/skills/lead/workflows/research.js"`; the args shape is at the top of the script, and `agentPrefix` follows `spawning.md`. The `devils-advocate` gets opus/high (opus/medium with `--lean`).
6. **Synthesize** `report.md` in the run folder: the answer first, then each sub-question's findings with sources and confidence. For every serious objection: adjust the claim or its confidence, or keep the claim and say why the objection doesn't hold. An objection you can't answer stays in the report as open.
7. **Gate 2**, only when the report goes somewhere outside the run folder: spawn a `writer` for the posted version and present Gate 2 per `gates.md`.

Return to the lead skill's step 8.
