# Dawa Saathi — Build phases

Do phases in order. Each phase ends with something that works and is committed.
If time runs out, cut from the "Cut first" column — never from Phases 01–07.

| # | Phase | Time box | Owner (suggested) | Cut first? |
|---|---|---|---|---|
| 00 | [Setup: accounts, tools, repo, data, samples](PHASE_00_SETUP.md) | 2 h | Lead | — |
| 01 | [Infra foundation (CDK: S3, DynamoDB, API, budgets)](PHASE_01_INFRA_FOUNDATION.md) | 2 h | Backend | — |
| 02 | [Data pipeline (normalise + etl-loader)](PHASE_02_DATA_PIPELINE.md) | 3 h | Data | — |
| 03 | [Extract λ (Bedrock vision + Guardrails)](PHASE_03_EXTRACT.md) | 2.5 h | Backend | — |
| 04 | [Match-price λ (saltKey matching + savings)](PHASE_04_MATCH_PRICE.md) | 2.5 h | Backend | — |
| 05 | [Speak λ + Step Functions + POST /scans](PHASE_05_WORKFLOW.md) | 2.5 h | Backend | audio (keep text) |
| 06 | [upload-url λ + kendras λ](PHASE_06_UPLOAD_KENDRAS.md) | 1.5 h | Backend | — |
| 07 | [Frontend (Next.js PWA)](PHASE_07_FRONTEND.md) | 5 h (parallel from Phase 01 using mocks) | Frontend | language picker |
| 08 | [Deploy frontend on Amplify + end-to-end test](PHASE_08_DEPLOY_E2E.md) | 1.5 h | Lead | — |
| 09 | [Hardening & observability](PHASE_09_HARDENING.md) | 2 h | Backend | dashboard polish |
| 10 | [Submission package](PHASE_10_SUBMISSION.md) | 3 h | Everyone | — |
| 11 | [Demo Day polish (after 5 Dec, only if shortlisted)](PHASE_11_DEMO_DAY.md) | 1–17 Dec | Everyone | — |

## Timeline (deadline 30 Nov 11:59 PM IST — submit by 9 PM)
- **29 Nov**: 00 → 01 → 02 → 03 (frontend dev starts 07 with mocks in parallel)
- **30 Nov morning**: 04 → 05 → 06
- **30 Nov afternoon**: 07 wired to real API → 08 → 09
- **30 Nov evening**: 10, submit by 9 PM

## How to use with an AI coding agent
For each phase, paste the "Prompt for your AI coding agent" block from the phase file.
The agent must read `CLAUDE.md`, `docs/API_CONTRACT.md`, `docs/DATA_MODEL.md` first.
After each phase: run its acceptance tests yourself, then `git commit`.
