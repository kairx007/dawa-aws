# Phase 08 — Deploy frontend on Amplify + end-to-end test  (1.5 h)

## Goal
A public live URL on Amplify Hosting that works end to end on a real phone.

## Prerequisites
Phases 05–07.

## Steps
1. Push to GitHub (repo can stay private until submission; Amplify can read private repos).
2. Amplify console → **Create new app → GitHub** → select repo/branch → **monorepo, app root `web`**.
3. Build settings — add `amplify.yml` at repo root:
   ```yaml
   version: 1
   applications:
     - appRoot: web
       frontend:
         phases:
           preBuild:
             commands:
               - curl -fsSL https://bun.sh/install | bash
               - export PATH="$HOME/.bun/bin:$PATH"
               - cd .. && bun install --frozen-lockfile && cd web
           build:
             commands:
               - export PATH="$HOME/.bun/bin:$PATH"
               - bun run build
         artifacts:
           baseDirectory: out
           files:
             - '**/*'
         cache:
           paths:
             - ../node_modules/**/*
   ```
4. Environment variables in Amplify: `NEXT_PUBLIC_API_URL=<ApiUrl ending /v1>`, `NEXT_PUBLIC_USE_MOCK=0`.
5. After first deploy, copy the Amplify URL (`https://main.<id>.amplifyapp.com`) and redeploy the backend
   with it allowed for CORS:
   ```bash
   cd infra && bunx cdk deploy -c allowedOrigins='["http://localhost:3000","https://main.<id>.amplifyapp.com"]'
   ```
   (Also updates the S3 bucket CORS for direct PUT uploads and `ALLOWED_ORIGIN` env.)
6. Optional: custom subdomain in Amplify (only if you already own a domain).

## End-to-end test script (`scripts/e2e.sh`)
Runs against the deployed API: health → upload → PUT → scan → kendras, prints timings and fails on any non-200.

## Prompt for your AI coding agent
```
Read CLAUDE.md. Implement Phase 08 from docs/phases/PHASE_08_DEPLOY_E2E.md: add amplify.yml for
the monorepo (app root web, artifacts web/out), make allowedOrigins CDK context drive API CORS,
S3 bucket CORS and the ALLOWED_ORIGIN Lambda env, and write scripts/e2e.sh that exercises
health → uploads → S3 PUT → scans → kendras against $API_URL with timings and non-zero exit on failure.
```

## Acceptance tests
- [ ] Amplify build green; live URL loads on a phone over 4G.
- [ ] Real prescription photo on the phone → savings + audio + Kendras.
- [ ] `bash scripts/e2e.sh` passes.
- [ ] No CORS errors in the browser console.
- [ ] Commit + tag `v0.9-live`.
