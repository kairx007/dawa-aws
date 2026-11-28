# Phase 11 — Demo Day polish (1–17 Dec, only if shortlisted on 5 Dec)

## Priorities (in order)
1. **Real-world proof (Bharat Impact = 30%)**: run the app with 20–50 real patients / a local chemist /
   a Jan Aushadhi Kendra owner. Record total ₹ saved, quotes, and 2 short video testimonials (with consent).
2. **Accuracy**: grow `samples/` to 40+ prescriptions; target ≥ 90% extraction accuracy; expand `brands.csv` to 300+.
3. **Voice input**: Amazon Transcribe (hi-IN) — "speak your medicine names" for users without a clear photo.
4. **Refill reminders**: EventBridge Scheduler one-off schedules → SNS/SES email (SMS needs DLT registration in India).
5. **Map**: Amazon Location Service map of Kendras (geocode only your state to save credits).
6. **WhatsApp channel** (stretch): Meta Business API approval takes days — only start if approved early.

## Live demo (3 min) + Q&A (2 min)
- Rehearse 5 times with a timer. Have a **backup video** and a **pre-loaded result** if Wi-Fi fails.
- Keep 3 printed handwritten prescriptions for the live scan.
- Prepare answers: hallucination risk ("AI reads, DB decides"), medical liability (Guardrails + disclaimer +
  pharmacist confirmation), data source freshness (weekly ETL), cost per scan, scaling to 10 lakh users,
  business model (B2G with PMBJP, pharmacy referrals), why not just the Sugam app (photo + voice + savings).

## Keep it running
- Check Billing → Credits weekly; keep Bedrock usage low (no load tests on Bedrock).
- Don't redeploy breaking changes after 15 Dec; tag `v1.0-demo` on the build you present.
