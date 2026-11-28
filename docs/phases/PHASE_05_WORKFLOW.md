# Phase 05 — Speak λ + Step Functions Express + POST /v1/scans  (2.5 h)

## Goal
`POST /v1/scans` runs the full pipeline synchronously and returns the complete `ScanResult`
(including Hindi summary text and an audio URL) in < 15 s.

## Prerequisites
Phases 03 and 04 deployed.

## Files
```
functions/src/speak/handler.ts
functions/src/speak/templates.ts   per-language sentence templates (hi, en, mr, ta, te, bn)
infra/lib/workflow.ts              Express state machine + API route
```

## Specification
### speak λ
Input: `ScanResult` (from match-price). Output: same + `summaryText`, `audioUrl`, `disclaimer`.
- Build `summaryText` from a **template per language** with the rupee figure inserted after formatting
  (`formatINR`). Don't machine-translate numbers. Hindi example:
  `"आप हर महीने लगभग ₹{monthly} और साल में ₹{yearly} बचा सकते हैं। दवा बदलने से पहले अपने डॉक्टर या फार्मासिस्ट से पूछें।"`
- Use **Amazon Translate** (`TranslateTextCommand`, source `en`) only for languages without a template
  and for short per-medicine notes; keep numbers outside translated strings.
- **Polly** `SynthesizeSpeechCommand`: `Engine: 'neural'`, `VoiceId: POLLY_VOICE ('Kajal')`,
  `LanguageCode: 'hi-IN'`, `OutputFormat: 'mp3'`, `TextType: 'text'`. If the neural call fails, retry with
  `Engine: 'standard'`, `VoiceId: 'Aditi'`. Audio only for `hi` and `en` (Polly has no Marathi/Tamil voice);
  other languages: Hindi audio + translated text.
- Put MP3 to `audio/<scanId>.mp3`, return a pre-signed GET URL (1 h).
- Permissions: `polly:SynthesizeSpeech`, `translate:TranslateText`, `s3:PutObject/GetObject` on `audio/*`.

### State machine (workflow.ts) — `StateMachineType.EXPRESS`, logging ALL to CloudWatch, tracing on
```
Start
 └─ Choice "HasItems?"
     ├─ $.body.items is present  → Pass (reshape to {lang,pin,items})
     └─ else                     → Task extract λ  (Retry: Lambda.ServiceException, TooManyRequests ×2 backoff 2s;
                                                    Catch UnreadableImageError → Fail "UNREADABLE_IMAGE")
 └─ Task match-price λ  (Retry ×2)
 └─ Task speak λ        (Retry ×1; Catch → Pass that returns result without audio)
 └─ Succeed
```
Input from API Gateway arrives as `{ body: {...} }` — map with `InputPath`/`Parameters` accordingly.

### API route
- **Preferred**: `apigateway.StepFunctionsIntegration.startExecution(stateMachine)` on `POST /scans`
  (uses `StartSyncExecution` for Express). Add a request validator + JSON model for the body.
- Verify the response has the CORS header. **If CORS headers are missing or the output shape is wrapped
  awkwardly, fall back** to a thin `scan-start` λ (StartSyncExecution via SDK, returns `ok(output)` /
  maps `UNREADABLE_IMAGE` → 422). Either is acceptable; document which one you used in README.
- Keep total latency under API Gateway's 29 s limit (target < 15 s).

## Prompt for your AI coding agent
```
Read CLAUDE.md and docs/API_CONTRACT.md. Implement Phase 05 from docs/phases/PHASE_05_WORKFLOW.md:
the speak Lambda (language templates with formatted rupee amounts, Polly neural Kajal hi-IN with
standard Aditi fallback, MP3 to s3 audio/, pre-signed GET URL), the Express state machine with the
HasItems choice, retries and catches exactly as specified, and the POST /scans route via
StepFunctionsIntegration.startExecution. Test from a browser-like request (curl with Origin
header) that CORS headers are present; if not, implement the documented scan-start Lambda fallback.
Return the exact ScanResult JSON from docs/API_CONTRACT.md.
```

## Acceptance tests
```bash
# upload a sample by hand first:
aws s3 cp samples/rx01.jpg s3://$BUCKET/rx-images/test-rx01.jpg
curl -s -X POST "$API_URL/scans" -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' \
  -d '{"key":"rx-images/test-rx01.jpg","lang":"hi","pin":"400076"}' -D - | head -40
```
- [ ] 200 with full `ScanResult`, `summaryText` in Hindi, working `audioUrl` (opens and plays).
- [ ] Response headers include `Access-Control-Allow-Origin`.
- [ ] `items` flow (no key) skips extract (check execution graph in Step Functions console).
- [ ] Blank image → 422 `UNREADABLE_IMAGE`.
- [ ] Commit.
