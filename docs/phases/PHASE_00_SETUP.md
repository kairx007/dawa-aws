# Phase 00 — Setup: accounts, tools, repo, data, samples  (2 h)

## Goal
Everything needed to build exists: AWS access works, Bedrock answers, the monorepo
skeleton is in place, raw data is downloaded, and 10–15 test prescriptions are collected.

## Prerequisites
None.

## A. Accounts (do by hand — an AI agent cannot do these for you)
1. **AWS Builder Center**: create profile + alias, complete **student verification (SheerID)**.
2. **Techfest**: register team on techfest.org, note the Team ID. Only the team leader submits.
3. **AWS account** (free plan, sign in with the same Builder ID). Region: **ap-southeast-2 (Sydney)** — this account (new AWS experience) is locked to one Region.
4. **Bedrock model access** (console → Bedrock → Model access):
   - Request access to an **Anthropic Claude vision-capable model** (fill the one-time Anthropic use-case form).
   - Also enable an **Amazon Nova** vision model as a fallback.
   - Console → Bedrock → *Cross-region inference* → copy the **APAC inference profile ID** for the Claude model.
     This is your `BEDROCK_MODEL_ID`.
5. **Budget**: Billing → Budgets → create a $20 monthly budget with an email alert (CDK also adds one in Phase 01).
6. Check Billing → Credits after the first Bedrock calls to confirm usage is drawn from credits.

## B. Local tools (macOS)
```bash
brew install awscli node@22 git jq     # Node is still needed: CDK CLI and esbuild run on it
brew install oven-sh/bun/bun           # or: curl -fsSL https://bun.sh/install | bash
bun --version                          # 1.x
bunx cdk --version                     # CDK v2 via bunx, no global install needed
aws configure sso          # or: aws configure  (IAM user access key) — you type the secrets, not the AI
aws sts get-caller-identity
aws configure set region ap-southeast-2
```
Quick Bedrock smoke test (replace MODEL_ID):
```bash
aws bedrock-runtime converse --region ap-southeast-2 \
  --model-id "$BEDROCK_MODEL_ID" \
  --messages '[{"role":"user","content":[{"text":"Reply with OK"}]}]'
```

## C. Repo skeleton (AI agent can do this part)
Create a GitHub repo `dawa-saathi` (public later, at submission). Then scaffold:
```
package.json            {"private":true,"workspaces":["shared","functions","infra","web"],
                          "scripts":{"test":"bun test"}}
tsconfig.base.json      strict, target ES2022, module NodeNext, moduleResolution NodeNext
.gitignore              node_modules, cdk.out, .next, out, .env*, *.log, data/raw/*.pdf
.editorconfig, .nvmrc   (22)
shared/                 package.json (name "@ds/shared"), src/index.ts, tests with bun:test
functions/              package.json (deps: @aws-sdk/client-*, @aws-lambda-powertools/*, zod, ulid, fastest-levenshtein; dev: @types/aws-lambda, @types/bun)
infra/                  `bunx cdk init app --language typescript` then move into workspace (delete its package-lock.json)
web/                    `bun create next-app web --ts --tailwind --app --eslint --src-dir --import-alias "@/*"`
bun.lock                committed (CDK bundling uses it as depsLockFilePath)
data/raw/ data/clean/ data/scripts/
samples/                (prescription photos; see E)
```

## D. Data download (by hand, ~30 min)
Save into `data/raw/`:
1. **PMBJP product list with MRP** — from the official Jan Aushadhi website (product list / price list,
   usually PDF or Excel). Note the URL and download date in `data/raw/SOURCES.md`.
2. **Jan Aushadhi Kendra list** — from the official website (store locator / Kendra list by state).
   For the hackathon, Maharashtra (or your state) is enough; full India if available.
3. **Brand price list**: start `data/clean/brands.csv` (format in `docs/DATA_MODEL.md`) with the
   top ~150 chronic-care brands (diabetes, BP, thyroid, cholesterol, acidity, cardiac).
   Verify at least the top 30 from pack labels / pharmacy bills. Mark the rest `source=approx`.

If any official file cannot be downloaded, stop and tell the team — Phase 02 depends on it.

## E. Test prescriptions (by hand)
Collect 10–15 real prescription photos (family/friends, with consent). **Blur or crop patient
names, phone numbers and doctor registration numbers before committing.** Save as
`samples/rx01.jpg … rx15.jpg` and write the expected medicines for each in `samples/expected.json`:
```json
{ "rx01.jpg": [{ "brand": "Glycomet SR 500", "saltKey": "metformin:500#tab#mr", "dosesPerDay": 2 }] }
```
This is the ground truth for Phase 03 accuracy testing.

## Prompt for your AI coding agent
```
Read CLAUDE.md. Implement Phase 00 section C only (repo skeleton) exactly as described in
docs/phases/PHASE_00_SETUP.md. Use Bun workspaces (bun install, bun.lock). Create shared/, functions/, infra/, web/,
data/, samples/ with the package.json files, tsconfig.base.json, .gitignore, .nvmrc.
Add one passing placeholder test (bun:test) to shared and functions. Remove any
package-lock.json files so bun.lock is the only lock file.
Do not create any AWS resources. Do not add real data. Finish by running `bun install`
and `bun test` at the repo root and show me the output.
```

## Acceptance tests
- [ ] `aws sts get-caller-identity` prints your account.
- [ ] Bedrock `converse` smoke test returns text.
- [ ] `bun install && bun test` at repo root passes; only `bun.lock` exists (no package-lock.json).
- [ ] `cd infra && bunx cdk synth` works (empty stack).
- [ ] `data/raw/` has the PMBJP list + Kendra list; `data/clean/brands.csv` has ≥ 30 verified rows.
- [ ] `samples/` has ≥ 10 anonymised images + `expected.json`.
- [ ] First commit pushed to GitHub.

## Pitfalls
- Bedrock "AccessDeniedException": model access not granted yet, or wrong region, or you used the
  base model ID instead of the **inference profile ID**.
- Don't let the AI agent run `aws configure` with keys — type credentials yourself.
