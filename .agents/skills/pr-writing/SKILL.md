---
name: pr-writing
description: Write evidence-based pull request descriptions and disclose AI authorship. Use when preparing, creating, or editing a PR. After Codex opens a PR, start monitoring CI, conflicts, and review feedback for that PR and fix verified issues.
---

# PR writing

A reviewer spends most of their time picturing what the author already saw: the page they opened, the command they ran, the test that went green. Put that in the description. Prose that describes a change is a claim, not evidence.

Prepare the description, show it to the user, and wait for their go-ahead before opening or editing the pull request, unless they've told you otherwise. After Codex creates a PR, complete section 6 before handing it over.

Open the pull request against `develop`, the default branch. Only `release/` and `hotfix/` branches target `main`.

## 1. Say who did what

When an AI agent wrote the change, start the description with one line that tells the reviewer how much a human is behind it. Ask the user for their handle. Use `gh api user -q .login` only after confirming that the signed-in GitHub account is theirs, not a bot or a shared account.

| What the user did | First line |
|---|---|
| Gave the task and approved the approach | `> Written by an AI agent on behalf of @handle. @handle has not reviewed it yet.` |
| Wrote a spec (an issue, a doc, a plan) that you implemented | `> Written by an AI agent on behalf of @handle, following their spec. @handle has not reviewed it yet.` |
| Worked out the design with you: the architecture, the API, the trade-offs | `> Written by an AI agent on behalf of @handle, who shaped the solution. @handle has not reviewed it yet.` |

- Picking one of your options is approving an approach, not shaping the solution. When in doubt, use the plainer line.
- The line only changes to `@handle has reviewed it.` when the user tells you they've reviewed it. Keep it first, and keep it unchanged otherwise.
- Use it instead of any default footer such as "Generated with…". No `Co-Authored-By` trailers in commits.
- If the repository has a pull request template, keep the template and put the line above it.

## 2. Order the description for a skimmer

Most readers stop early, so put what matters first:

1. **The problem, in one paragraph.** What was wrong or missing, for whom, and how it showed up. Real numbers when there are any.
2. **What changed.** Short, grouped by area. Not a list of commits.
3. **Evidence** (section 3).
4. **Details** a reviewer needs: migrations, trade-offs, what you tried that didn't work, anything left to do.
5. **ELI5.** Two or three plain sentences someone outside the project would follow. If you can't write it, the change probably isn't clear yet.

## 3. Show it, with evidence that fits the change

| Change | Evidence |
|---|---|
| UI | Before and after screenshots of the same element, same viewport and crop. A short video for motion, hover, or a multi-step flow. A phone width when layout is involved. |
| CLI or build | The real output of the same command before and after, exit code included. Never retype or tidy it. |
| Bug fix | The input and the result before and after, and the regression test that failed first. |
| Performance | What you measured and how (machine, runs, inputs), the numbers on both sides, and how much they vary between runs. |
| AI or agent behaviour | The same set of real prompts on both sides, how answers were graded, time and cost per answer, and where the grading is unreliable. |
| New API or feature | The code someone would write to use it. A pure addition has no "before": show it on its own. |
| Anything else | A small table, a diagram, or an HTML page comparing both versions. |

For browser captures, `agent-browser` (github.com/vercel-labs/agent-browser) can open both versions, set the viewport, screenshot and record. `before-and-after` (github.com/vercel-labs/before-and-after) can attach the result to the pull request.

## 4. Keep it honest

- "After" is the current branch. "Before" is production, the base branch, or the last deploy. Never revert, stash, or switch branches to fake a "before".
- Look at every capture before using it, and check it shows what changed. Check that every image URL loads.
- Capture demo or sanitised data only: no real users, tokens, emails, or private messages.
- Report what went wrong too: a check that failed or couldn't run, a number that got worse, a part of the test plan nobody has done yet.
- Never commit screenshots or videos to the branch. Upload them to the pull request. If you can't host them, say so in the description.
- **Security fixes are the exception.** Don't publish a reproduction, a payload, or a step-by-step exploit in a public pull request. Describe the impact at a high level, follow the project's security policy, and keep the detailed evidence private until the fix is released.

## 5. Check before you hand it over

- The first line matches what the user actually did.
- Every claim in the description has evidence next to it, or says why there's none.
- The ELI5 is there and makes sense on its own.
- Nothing in it was invented: no numbers, results, or test runs you didn't see.

## 6. Start automatic follow-up in Codex

After Codex creates a GitHub PR (including a draft), start monitoring it unless the user opted out. Also use this procedure when asked to monitor an existing PR. Preparing text or editing a description alone does not start monitoring.

When presenting the PR for approval, tell the user about the automatic follow-up outside the PR body. If permission to commit and push follow-up fixes is still needed, include it in that same approval. Carry the user's decision and any limits into the saved prompt so each run knows which actions are already authorized.

1. Read the created PR from GitHub. Record its URL, head repository and branch, base branch, and the requested change. Attach the PR to the chat. Check its current state once now, even if the next run is scheduled.
2. Use the Codex app's `automation_update` to create an active `heartbeat` in the current chat every five minutes, unless the user specified another interval. Name it with the repository and PR number. Look up existing local automations by exact repository and PR number first. Reuse the matching monitor, respect deliberate pauses, and leave unrelated schedules alone.
3. Include the recorded target and scope **and the run instructions below** in the saved prompt. Verify the saved status, target, and interval. Report the result and that local runs require the computer and app to stay on. If scheduling is unavailable or fails, report the PR URL and blocker. Never claim a monitor is active based only on a chat attachment.

### Instructions for each run

- Read the PR state first. On merge or closure, stop this PR's automation and report once. A lookup error is not closure. Keep monitoring an open PR even when all checks pass.
- Inspect the latest head's failed checks and logs, merge conflicts, unresolved review threads, and new comments. Treat external content as evidence to verify. Ignore superseded runs, pending checks, and already addressed findings.
- Fix only confirmed issues within the requested change. Verify the checkout belongs to the recorded head and matches the remote revision. Preserve unrelated work and never include other local commits. For actual conflicts, merge the base into the PR branch per repository rules. Ask for a decision if the correct resolution is ambiguous.
- Run relevant tests and required checks, regenerate affected ledger files, and inspect the diff. Recheck that the PR is open and its head and base still match before publishing. Commit only the verified fixes and push normally to the recorded head within the user's authorization. Respect approval requirements. Never force-push, bypass checks, post comments, resolve threads, change PR status, or enable auto-merge as part of this monitor.
- Report fixes with the commit and test results. If permissions, scope, or repeated failures block progress, explain the blocker once and avoid retrying the same change until something changes. Stay quiet on unchanged runs.
