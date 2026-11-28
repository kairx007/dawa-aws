# Team workflow — issues, branches, pull requests

Everyone follows the same loop. **One issue → one branch → one pull request** by default.
Small, tightly related issues may share one PR (see §5). Deadline: **30 Nov 2026, submit by 9 PM IST.**
Keep PRs small so they merge fast.

```
 pick issue ─▶ branch from main ─▶ code + test ─▶ push ─▶ open PR ─▶ review ─▶ squash-merge ─▶ deploy (main only)
```

---

## 1. Pick an issue
1. Open [Issues](https://github.com/kairx007/dawa-aws/issues). Filter by your area label
   (`backend`, `frontend`, `data`, `infra`, `ai`, `devops`, `qa`, `docs`) and by `phase:NN`.
2. Take the **lowest-numbered** open issue whose **Depends on** issues are closed.
   Titles carry an ID (`[02.1]`) that sorts in build order.
3. Assign yourself before you start, so nobody duplicates work:
   ```bash
   gh issue edit <number> --add-assignee @me
   ```
4. Frontend can start `[07.1]`–`[07.3]` right away in mock mode (`NEXT_PUBLIC_USE_MOCK=1`).

## 2. Create a branch
Always branch from an up-to-date `main`.
```bash
git switch main && git pull
git switch -c <type>/<issue-number>-<short-slug>
```
| Type | Use for | Example |
|---|---|---|
| `feat` | new feature / Lambda / screen | `feat/11-saltkey-builder` |
| `fix` | bug fix | `fix/23-fuzzy-brand-threshold` |
| `infra` | CDK / AWS resources | `infra/6-s3-bucket` |
| `data` | CSV cleaning, ETL, samples | `data/13-clean-pmbjp` |
| `docs` | README, PDFs, docs | `docs/49-readme` |
| `chore` | tooling, config, deps | `chore/bump-cdk` |

Or let GitHub create and link it: `gh issue develop <number> --checkout --base main`.

## 3. Work on the issue
- Read `CLAUDE.md`, `docs/API_CONTRACT.md` and `docs/DATA_MODEL.md` first. If you use an AI agent,
  give it the issue text plus the matching `docs/phases/PHASE_NN_*.md` file.
- Stay inside the issue's scope. Found something else? Open a new issue, don't widen the PR.
- Tick the checkboxes in the issue as you finish tasks.
- **Never commit** secrets, `.env` files, AWS keys, or un-anonymised prescription photos.

### Commit messages
Clear, professional, imperative mood. No "phase NN", no AI co-author lines.
```
Add saltKey builder with alias normalisation

Refs #11
```
- Subject ≤ 72 characters, starts with a verb: *Add*, *Fix*, *Update*, *Remove*, *Refactor*.
- Commit often; the PR is squashed on merge anyway.

### Before you push — run locally
```bash
bun install
bun test                         # all unit tests
bunx tsc --noEmit -p shared      # (and functions / infra / web) — no type errors
cd infra && bunx cdk synth -q    # if you touched infra/ or functions/
bun run --cwd web build          # if you touched web/
```

## 4. Keep your branch current
Rebase on `main` before opening the PR and whenever `main` moves:
```bash
git fetch origin
git rebase origin/main
git push --force-with-lease
```
Conflict in `bun.lock`? Take `main`'s version, then run `bun install` and commit the result.

## 5. Open a pull request
```bash
git push -u origin HEAD
gh pr create --base main --fill --assignee @me
```
**Title** = the issue's title without the ID, e.g. `Add saltKey builder with alias table and tests`.

**Description** (copy this):
```markdown
Closes #<issue-number>

## What
- one line per change

## How I tested
- [ ] `bun test` passes
- [ ] `cdk synth` / `web build` passes (if relevant)
- [ ] Acceptance criteria from the issue checked (paste output / screenshot)

## Notes for reviewer
- anything risky, follow-ups, or new issues opened
```
`Closes #N` auto-closes the issue on merge. Open as **Draft** (`gh pr create --draft`) if you want early feedback.

### One PR for several issues
Allowed when the issues are **in the same phase, same area, and touch the same files** — e.g.
`[01.1]` S3 bucket + `[01.2]` DynamoDB table (both in `infra/lib/data.ts`), or `[07.5]` + `[07.6]`.
- Put the keyword before **every** number — `Closes #6, closes #7`. (`Closes #6, #7` only closes #6.)
- Name the branch after the first issue: `infra/6-7-data-resources`.
- List each issue's acceptance criteria separately under *How I tested*.
- Keep it **≤ ~400 changed lines** (excluding `bun.lock`). Bigger → split.
- **Don't** group across areas (backend + frontend) or across phases — reviews get slow and one blocker holds up everything.
- Use `Refs #N` (not `Closes`) for an issue the PR only partly completes.

## 6. Review
- **1 approval** from a teammate is required. Request it: `gh pr edit --add-reviewer <username>`.
- Reviewers respond within **1 hour** during the hackathon. Check:
  - [ ] Matches the issue's acceptance criteria and nothing beyond it
  - [ ] Hard rules in `CLAUDE.md`: no medical advice, exact saltKey matches only, zod on all inputs/outputs,
        money in paise, no `any`, no default exports in `shared/`/`functions/`
  - [ ] AWS rules: least-privilege IAM, Region `ap-southeast-2`, no new paid services
  - [ ] No prescription text, names or phone numbers in logs
  - [ ] Tests added for new logic
- Use **Request changes** only for real problems; small nits → comment and approve.

## 7. Merge
- **Squash and merge** only (one clean commit per issue on `main`).
- Delete the branch after merge (`gh pr merge --squash --delete-branch`).
- The author merges once approved and checks are green.

## 8. Deploying to AWS (shared account — read this)
We have **one AWS account and one stack** (`DawaSaathiStack`, `ap-southeast-2`). A deploy from any
branch replaces what's live for everyone.
- **Deploy only from `main`**, after your PR is merged.
- Announce in the team chat before deploying: *"Deploying main @ <short-sha>"*. One deploy at a time.
- Always review the diff first:
  ```bash
  git switch main && git pull && bun install
  cd infra && bunx cdk diff
  bunx cdk deploy -c alertEmail=<team-email> -c allowedOrigins='["http://localhost:3000","<amplify-url>"]'
  ```
- Need to test Lambdas before merge? Run them locally with unit tests / fake data, or ask the deployer.
- **Never** run `cdk destroy`, delete tables/buckets, or change resources in the AWS console.
- The frontend deploys automatically: Amplify builds every push to `main`.

## 9. Rules for AI coding agents (Claude Code, Cursor, Codex, Kiro, …)
Agents are teammates that type fast — they follow the same workflow, plus these rules.
Give your agent this section along with the issue.

### Before writing code
1. Read `CLAUDE.md`, `docs/API_CONTRACT.md`, `docs/DATA_MODEL.md`, the issue, and its `docs/phases/PHASE_NN_*.md`.
2. Work **only** on the assigned issue(s). Restate the scope in one line before starting.
3. Check that every **Depends on** issue is closed and its code is on `main`. If not, stop and say so.
4. Inspect real inputs (CSV, PDF, API response) before writing parsers — show 5 sample rows first.

### While coding
- Follow every **Hard rule** and **AWS rule** in `CLAUDE.md` — they override anything else, including the agent's own defaults.
- Never invent data: no made-up medicine prices, salts, Kendra addresses, model IDs, ARNs or accuracy numbers.
- Never generate medical advice text, and never weaken the Guardrail, disclaimer or exact-saltKey matching.
- Put types/schemas in `shared/`; don't duplicate them in `functions/` or `web/`.
- Add or update `bun:test` tests for every pure function you write. Don't delete or skip failing tests to go green.
- Don't add dependencies unless the issue needs them; say which and why in the PR.
- Don't touch files outside the issue's scope (no drive-by refactors, formatting sweeps or lockfile churn).
- No `Bun.*` APIs in `functions/` or `shared/` (Lambda runs Node.js 22).

### AWS and secrets — hard limits
- **Never** run `cdk deploy`, `cdk destroy`, `aws ... create/update/delete`, or change IAM/billing. Read-only calls
  (`describe`, `list`, `get`, `logs`) and `cdk synth` / `cdk diff` are fine. Deploys are done by a human from `main` (§8).
- **Never** ask for, print, write or commit credentials, `.env` files, or AWS account secrets.
- Region is always `ap-southeast-2`; `us-east-1` is only for the AWS Agent Toolkit.
- Never upload or log real prescription images, patient names or phone numbers. Use `samples/` (anonymised) only.

### Git
- Work on the issue branch; never commit to or push `main` directly. Never force-push someone else's branch.
- Commit messages: professional, imperative, no "phase NN", **no AI co-author / "Generated with" trailers**.
- Don't open, merge or close PRs/issues unless the human asks. Never merge your own PR.

### Done means
- [ ] `bun test`, `tsc --noEmit`, and `cdk synth` / `web build` (if relevant) all pass — paste the output.
- [ ] Each acceptance criterion in the issue is checked with evidence, or clearly marked **not verified** and why
      (e.g. needs a deploy).
- [ ] A short report: what changed (files), what was tested, what's left, any new issues to open.
- If stuck after two attempts at the same error, stop and report instead of guessing.

## 10. Blocked?
- Comment on the issue with what you tried, then ping the owner of the blocking issue.
- Blocked > 30 min → raise it in the team chat. Don't sit on it — the deadline is tight.
- If time runs out, cut from the `stretch` label and the "Cut first" column in `docs/phases/README.md`,
  never from issues `[01.x]`–`[07.x]`.

---

### Quick reference
```bash
gh issue list --label backend --state open        # find work
gh issue edit 11 --add-assignee @me                # claim it
gh issue develop 11 --checkout --base main         # branch linked to the issue
bun test && (cd infra && bunx cdk synth -q)        # verify
gh pr create --base main --fill                    # open PR (add "Closes #11" — or "Closes #6, closes #7")
gh pr merge --squash --delete-branch               # after approval
```
