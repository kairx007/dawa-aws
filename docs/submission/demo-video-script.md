# Dawa Saathi — demo video script (target 2:40, hard limit 3:00)

Record the phone screen (or Chrome DevTools device mode at 390 px) plus a voice-over. Speak slowly; keep
every number on screen while you say it. Total spoken words ≈ 330.

| Time | On screen | Voice-over |
|---|---|---|
| **0:00–0:15** | Title card: "Dawa Saathi — Same medicine. Lower price." Then a handwritten prescription. | "Millions of Indians buy the same medicines every month for diabetes, BP or thyroid — usually as expensive brands. The government's Jan Aushadhi Kendras sell the same medicines as generics, far cheaper. But nobody can read a prescription and know which generic is *exactly* the same." |
| **0:15–0:30** | Problem slide: brand → salts + strength + form + release type. Highlight "SR". | "Same medicine means same salts, same strength, same form — and the same release type. Metformin 500 sustained-release is not metformin 500. A near-match is unsafe." |
| **0:30–0:45** | Open **dawasaathi.kairx.dev** on the phone. Show Hindi home, PIN 400076, tap *पर्चा स्कैन करें*. | "Dawa Saathi is a web app — no install, no login. Pick your language, enter your PIN, and photograph the prescription." |
| **0:45–1:05** | Live scan: preview → processing steps ticking (show the seconds counter) → result. | "The photo goes straight to S3. A Step Functions workflow on AWS runs three steps: an AI vision model *reads* each medicine, our database *decides* the exact generic, and Amazon Polly speaks the result. About seven seconds." |
| **1:05–1:30** | Results (use `/?demo=1&state=results` if live brand prices aren't loaded yet): savings banner ₹704/month, tap **सुनें** (audio plays ~5 s), scroll the medicine cards. | "Here's the saving: ₹704 a month, over ₹8,000 a year — said aloud in Hindi. Each card shows the prescribed brand next to the Jan Aushadhi generic with exactly the same salt and strength." |
| **1:30–1:45** | Confirm screen (`/?demo=1&state=confirm`): Thyronorm, edit 25 mcg, *Recalculate*. | "If the AI isn't sure, it asks. The user fixes the brand, strength or doses — and the saving is recalculated. The AI never picks a substitute; it only reads." |
| **1:45–1:58** | Scroll to Kendras → tap *रास्ता देखें* → Google Maps opens. | "Then the nearest Jan Aushadhi Kendras — over 21,000 across all 36 states and UTs — with directions." |
| **1:58–2:05** | Switch language to Tamil/English; show the disclaimer. | "Six languages, and on every screen: confirm with your pharmacist or doctor before switching." |
| **2:05–2:35** | As-built architecture diagram (Build Summary p.1), highlight in order: API Gateway → Step Functions → Lambda → Bedrock/Guardrails & Polly → DynamoDB/S3 → Amplify. | "It's fully serverless on AWS: API Gateway, Lambda, Step Functions Express, DynamoDB with 1,389 exact-match generics, S3, Polly, Amplify, all in one CDK stack. Bedrock with Guardrails is the default vision model. Photos auto-delete in 24 hours; there are no logins and no personal data in logs." |
| **2:35–2:50** | Closing card: live URL, GitHub URL, "Same medicine. Lower price." | "Dawa Saathi — same medicine, lower price. Try it at dawasaathi.kairx.dev." |

## Before recording
- [ ] Use only a **fictional or fully anonymised** prescription (no real names, phones, registration numbers).
- [ ] If brand prices are not loaded yet, film the savings part with `?demo=1` and **say it is sample data**
      ("here's what the saving looks like with brand prices loaded"). Don't present sample figures as a real patient's.
- [ ] Warm up the API once before recording (first call is a cold start, ~4 s slower).
- [ ] Phone volume up for the Polly audio; 1080p; no notifications.

## Shot links
- Live: https://dawasaathi.kairx.dev
- Demo states: `/?demo=1&state=results`, `/?demo=1&state=confirm`, `/?demo=1&state=processing`, `/?demo=1&state=unreadable`
- Architecture: `docs/submission/build-summary.pdf`, page 1
