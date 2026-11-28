# Phase 10 — Submission package  (3 h — submit by 9 PM on 30 Nov)

## Required deliverables (one Google Drive folder, link pasted by the TEAM LEADER on techfest.org)
1. **Live prototype URL** (Amplify) — must stay up until Demo Day (17 Dec).
2. **Idea Brief** (PDF): problem, who it's for, how it works, impact. Reuse `dawa_saathi.pdf` pages 1.
3. **Build Summary** (PDF): AWS services used and why + architecture diagram. Reuse pages 2–3 + the landscape diagram.
   Update it to match what you actually built (remove anything not implemented).
4. **Code repository**: public GitHub link.
5. **Demo video** (< 3 min, MP4, uploaded to the Drive folder; also unlisted YouTube as backup).
6. Your **AWS Builder Center alias** and **idea title** in the submission form.

## README.md (repo root) sections
- One-line pitch + live URL + 30-second GIF
- Problem (with 2–3 cited numbers) · How it works (diagram) · AWS services table
- Safety & privacy design · Accuracy results (from eval) · Cost per scan
- Run locally / deploy (`bun install`, `cd infra && bunx cdk deploy`, `bun run --cwd web dev`, env vars) · Team

## Demo video script (≤ 2:50)
| Time | Scene |
|---|---|
| 0:00–0:20 | Hook: a real person's monthly medicine bill (₹1,400). "The same salts cost ₹235 at Jan Aushadhi — but nobody tells you." |
| 0:20–0:35 | Problem: 85% say healthcare cost is their top worry; 20,149 Kendras; handwritten brand-name prescriptions. |
| 0:35–1:35 | Live demo on a phone: photograph handwritten Rx → progress → savings banner → Hindi audio → medicine rows → nearest Kendra. |
| 1:35–2:05 | How it works: architecture diagram; Step Functions graph lighting up; "AI reads, database decides". |
| 2:05–2:30 | Safety: Guardrails refusing "Can I stop my BP tablet?"; images deleted in 24 h; no login. |
| 2:30–2:50 | Impact: CloudWatch dashboard total ₹ saved by test users; "why most Indian families should care"; live URL on screen. |

## Final checklist
- [ ] Live URL works in an incognito window on mobile data.
- [ ] Repo is public, has no secrets (`git log -p | grep -i -E "aws_secret|password"` returns nothing).
- [ ] PDFs updated to match the real build.
- [ ] Drive folder shared "Anyone with the link can view".
- [ ] Team leader submitted on techfest.org **before 9 PM**; screenshot of confirmation saved.
- [ ] Builder Center student verification shows **verified**.

## Prompt for your AI coding agent
```
Read CLAUDE.md and the whole repo. Write README.md exactly per the sections in
docs/phases/PHASE_10_SUBMISSION.md, using real numbers from data/scripts/eval_extract.ts output
and the CloudWatch metrics I paste. Then draft a 2:50 demo voice-over script following the
table, in simple English, with on-screen text suggestions. Do not claim features that are not implemented.
```
