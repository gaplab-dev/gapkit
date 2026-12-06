# Design mode

From a design problem to a reviewed `design.md`. No code. Shared rules live in `<plugin>/shared/`; spawning follows `spawning.md`.

1. **Context**: the code around the problem, the repo's recorded architecture decisions, and the human-made sources that constrain it.
2. **Grill**: invoke `gapkit:grill` on goals, constraints, scale and what must not change.
3. **Spec**: write `spec.md` from the template, covering the problem and constraints (no tickets).
4. **Gate 1**: show the problem statement, the constraints, the questions the design must answer, and the cost estimate. Wait for approval.
5. **Architect**: spawn `architect` (opus/high, or fable if opted in). Class A open questions it raises go back to step 2, then the architect revises.
6. **Devil's advocate**: spawn `devils-advocate` on `design.md`. Answer each objection as in build mode.
7. **Present** the design: the chosen option, the alternatives and why they lost, the objections and your answers, departures from recorded architecture decisions. The human may ask for another pass; repeat steps 5 and 6 for it.
8. **Gate 2**, only when the design is posted somewhere (a ticket, a PR, a doc): spawn a `writer` and present Gate 2 per `gates.md`.

Return to the lead skill's step 8.
