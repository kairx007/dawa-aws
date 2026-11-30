# Dawa Saathi — demo video script (≈ 2:45, limit 3:00) · Team Kairx

## What makes it stand out
1. **A real scan, live, on a phone**, with the seconds counter visible. Most teams show mockups.
2. **A safety moment:** the app *refuses* ("No exact generic"), and "Glycomet **SR**" maps to sustained-release, not the plain tablet.
3. **The Hindi voice:** let the audio play about 4 s.
4. **Real AWS:** 5 s of the X-Ray trace map or CloudWatch metrics, plus `bun test` showing 230 pass.
5. **Honesty:** one line on Bedrock implemented and Groq for the demo.

## Script
| Time | Show | Say |
|---|---|---|
| 0:00–0:12 | Fictional handwritten prescription. Text: "Same medicine. Lower price." | "Every month, millions of Indians buy the same medicines for diabetes, BP and thyroid — at brand prices. Jan Aushadhi sells the exact same medicines far cheaper. The problem? Nobody can read a prescription and know which generic is *exactly* the same." |
| 0:12–0:22 | Close-up "Glycomet **SR** 500", SR circled. | "And 'exactly' matters. SR means sustained-release. Give someone the plain tablet instead, and it's the wrong medicine." |
| 0:22–0:50 | Phone, live: dawasaathi.kairx.dev → Hindi → PIN → scan → processing (seconds counter) → results. | "Meet Dawa Saathi. No app, no login. Photograph the prescription… it uploads straight to AWS, an AI reads each medicine, and our database finds the exact Jan Aushadhi generic. About seven seconds." |
| 0:50–1:00 | Live result cards. | "Every medicine is matched by salt, strength, form *and* release type. Glycomet SR maps to sustained-release metformin — exact, never 'close enough'." |
| 1:00–1:20 | `/?demo=1&state=results`: ₹704/month banner, tap सुनें (audio 4 s). On screen: **"Sample data"**. | "Here's what a family sees with brand prices loaded: about ₹700 a month saved — over ₹8,000 a year. And it says it aloud, in Hindi." |
| 1:20–1:32 | "No exact generic" card (Zyrova F). | "And when there's no exact match, it says so. We'd rather show nothing than show the wrong medicine." |
| 1:32–1:45 | Confirm screen: Thyronorm 25 mcg → Recalculate. | "If the handwriting is unclear, it asks — the user confirms brand, strength and doses. The AI only reads. Our rules decide." |
| 1:45–1:58 | Kendras → रास्ता देखें → Google Maps. | "Then, the nearest Jan Aushadhi Kendras — over 21,000 across India — with directions." |
| 1:58–2:05 | Switch to Tamil, then English; point at the disclaimer. | "Six languages. And always: confirm with your pharmacist or doctor." |
| 2:05–2:30 | System design page → AWS X-Ray trace map / CloudWatch metrics → terminal `bun test` (230 pass). | "Under the hood it's fully serverless on AWS: API Gateway, Lambda, a Step Functions workflow, DynamoDB with 1,389 exact-match generics, S3, Polly for the voice, Amplify for hosting — one CDK stack, 230 automated tests. Photos auto-delete in 24 hours." |
| 2:30–2:40 | Last PDF page (Note: Groq) with the CLI error. | "We built the AI step on Amazon Bedrock with Guardrails. Our hackathon account's Free plan blocks Bedrock, so for this demo it runs on Groq — switching back is one flag." |
| 2:40–2:48 | End card: dawasaathi.kairx.dev · Team Kairx | "Dawa Saathi. Same medicine. Lower price. Try it at dawasaathi.kairx.dev." |

## Before recording
- [ ] Warm up: do one scan first (the first call is a cold start, ~4 s slower).
- [ ] Fictional prescription only: Glycomet SR 500, Telma-AM 40/5, Pan 40, Thyronorm 25 mcg (the four tested live). No real names or phones.
- [ ] Label ₹704 as **sample data** on screen; live brand prices aren't loaded yet.
- [ ] Portrait phone capture (or Chrome DevTools at 390 px), 1080p, notifications off, volume up.
- [ ] X-Ray: AWS Console → CloudWatch → X-Ray traces → Trace map (ap-southeast-2), right after the test scan.

## Links
- Live: https://dawasaathi.kairx.dev
- Demo states: `/?demo=1&state=results`, `/?demo=1&state=confirm`, `/?demo=1&state=unreadable`
- PDF: `docs/submission/dawa-saathi-submission.pdf` (system design p.3, Groq note p.4)
