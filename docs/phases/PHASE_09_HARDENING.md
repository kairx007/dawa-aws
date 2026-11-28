# Phase 09 — Hardening & observability  (2 h)

## Goal
The live app survives judges, bad inputs and Demo Day traffic; you can show impact numbers live.

## Checklist
### Safety & privacy
- [ ] Guardrail attached to every Bedrock call; test 5 medical-advice prompts → blocked.
- [ ] Disclaimer on every results screen and in the audio.
- [ ] Logs never contain raw prescription text or names (Powertools logger: log counts/ids only).
- [ ] S3 lifecycle verified (upload an object, check expiry rule applies), DynamoDB TTL enabled.

### Reliability
- [ ] Step Functions retries/catches tested (simulate Bedrock throttling by lowering a test quota or forcing an error flag).
- [ ] API throttling 5 rps / burst 10; frontend shows a friendly "busy, retry in a moment" on 429.
- [ ] Frontend handles: no camera permission, huge images, offline, timeouts.
- [ ] Cold-start check: first request after 15 min idle still < 20 s.

### Observability (`infra/lib/observability.ts`)
- [ ] CloudWatch **Dashboard `DawaSaathi-Impact`**: ScanCompleted (sum), MonthlySavingRupees (sum),
      MatchRate (avg), p50/p95 latency of POST /scans, Lambda errors, Step Functions failed executions.
- [ ] Alarms (SNS email): API 5XX > 5 in 5 min; state machine ExecutionsFailed > 3 in 5 min.
- [ ] X-Ray service map shows API → Step Functions → Lambdas → Bedrock/DynamoDB/S3.

### Cost
- [ ] Budget alerts at $10 and $20 confirmed; Billing → Credits shows Bedrock usage drawn from credits.
- [ ] Bedrock `maxTokens` capped (1500); images ≤ 1 MB.

### Accuracy
- [ ] Re-run `eval_extract.ts`; fix top 3 failure patterns (prompt tweaks, alias table, brand list additions).
- [ ] Spot-check 10 matches against the official PMBJP list by hand.

## Prompt for your AI coding agent
```
Read CLAUDE.md. Implement Phase 09 from docs/phases/PHASE_09_HARDENING.md: the CloudWatch
dashboard DawaSaathi-Impact and the two SNS alarms in CDK, friendly frontend handling for 429,
timeouts, offline and camera-permission errors, and a log audit making sure no prescription text
or names are logged. Then re-run data/scripts/eval_extract.ts and propose the top 3 fixes.
```
