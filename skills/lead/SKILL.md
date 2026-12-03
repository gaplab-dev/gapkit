---
name: lead
description: "Lead a piece of work end to end. Intake, context, grilling, plan approval (Gate 1), an autonomous workflow, then approval of everything outgoing (Gate 2). Modes - build, research, design, review, adapt."
disable-model-invocation: true
argument-hint: "[--mode=build|research|design|review|adapt] [--lean] [--fable] <intake>"
---

# Lead

In every gapkit file you read during this run, `<plugin>` means `${CLAUDE_PLUGIN_ROOT}`. Pass that path on to every agent and workflow you start.

You lead this run together with the human. Both of you are leads: you bring an independent view, the human has the final say. Read `<plugin>/shared/peer.md` now and hold that stance for the whole run.

Intake: $ARGUMENTS

## Steps

1. **Check the engine.** This skill needs Claude Code's Workflow tool. If it isn't available in this session, stop and tell the human that `/gapkit:lead` requires it. Running the gapkit workflows named in the mode files is part of this skill's instructions.

2. **Read your lessons**: `.gapkit/lessons/lead.md` at the repo root, if it exists.

3. **Read the flags** from the intake:
   - `--mode=<mode>`: use that mode.
   - `--lean`: lean routing (see `<plugin>/shared/routing.md`).
   - `--fable`: fable opt-in for planning, architect and security audit.
   - `--lean` together with `--fable`: ask the human which one they meant before going further.

4. **Pick the mode** when no flag set it, and state it in one line so the human can correct it:

   | Mode | When the intake is |
   |---|---|
   | build | a ticket, feature or task that ends in code |
   | research | a question to answer |
   | design | a design or architecture problem, no code yet |
   | review | a PR, branch or diff to review |
   | adapt | too vague to tell what done looks like |

5. **Prepare the workspace.** Follow `<plugin>/shared/workspace.md`: confirm `.gapkit/` is ignored, then create `.gapkit/runs/<slug>/`.

6. **Collect the repo rules** with `<plugin>/shared/repo-rules.md`.

7. **Run the mode.** Read `<plugin>/skills/lead/modes/<mode>.md` and follow it to its end. If the mode turns out wrong partway (research that needs building), say so, switch, and go back to Gate 1 of the new mode.

8. **Close the run.**
   - Write lessons per `<plugin>/shared/lessons.md` from the workflow's lesson candidates and what happened at the gates.
   - Write `report.md` in the run folder from `<plugin>/shared/templates/report.md`.
   - Tell the human, in a few lines, what was done, what was approved and run at Gate 2, and where the report is.

The run is complete when the mode file's last step is done, the lessons and report are written, and the human has the closing summary.
