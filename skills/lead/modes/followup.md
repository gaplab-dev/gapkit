# Follow-up mode

For an open PR that got reviews, comments, failing checks or a conflict. The process lives in the `gapkit:pr-followup` skill, so it works the same whether the human starts it through the lead or just says the PR got a review.

1. Invoke `gapkit:pr-followup` with the PR. It finds the run this PR came from, or creates one.
2. When the round ends with the PR still open, the run stays `pr-open`: tell the human to say so, or run `/gapkit:lead --resume <slug>`, when the next review comes in.
3. When the PR was merged or closed, the skill has closed the run.

The lead skill's step 8 doesn't apply here: lessons and the report are handled by the skill.
