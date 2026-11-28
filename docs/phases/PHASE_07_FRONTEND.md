# Phase 07 — Frontend: Next.js PWA  (5 h, can start right after Phase 01 using mocks)

## Goal
A polished, mobile-first app: take/upload a prescription photo → see savings per medicine and
total → hear it in Hindi → find the nearest Kendra. Works with mocks first, then the real API.

## Prerequisites
Phase 00 (web/ scaffold). Shared schemas from Phases 03–04 (until then, copy the API contract JSON as fixtures).

## Files
```
web/next.config.ts                 output: 'export', images: { unoptimized: true }
web/public/manifest.json, icons    PWA (name, short_name, theme_color, icons 192/512)
web/src/app/layout.tsx             fonts (Noto Sans + Noto Sans Devanagari), metadata, lang attr
web/src/app/page.tsx               single-page flow with states (below)
web/src/lib/api.ts                 typed client: createUpload(), putImage(), createScan(), getKendras()
web/src/lib/mock.ts                fixtures: scan-result.json, kendras.json (when NEXT_PUBLIC_USE_MOCK=1)
web/src/lib/compress.ts            browser-image-compression: maxSizeMB 1, maxWidthOrHeight 1568, jpeg
web/src/lib/i18n.ts                UI strings for en, hi, mr, ta, te, bn
web/src/components/                Hero, LanguagePicker, PinInput, CaptureButton, ProgressSteps,
                                   ConfirmItems, ResultCard, MedicineRow, SavingsBanner,
                                   AudioPlayer, KendraList, Disclaimer, ErrorState
```

## Screens / states (one page, state machine in React)
1. **Home**: product name + one-line promise ("Same medicine. Lower price."), language picker
   (default हिंदी), optional PIN input (6 digits, saved in localStorage), big **"Scan prescription"** button
   (`<input type="file" accept="image/*" capture="environment">`) + "Upload from gallery".
2. **Preview**: thumbnail, "Use this photo" / "Retake".
3. **Processing**: progress steps with friendly copy — Uploading → Reading prescription → Finding generics →
   Calculating savings. Show elapsed seconds. Timeout message at 30 s.
4. **Confirm** (only if any `needsConfirmation`): editable rows (brand, strength, doses/day) for flagged items →
   "Recalculate" calls `POST /scans` with `items`.
5. **Results**:
   - **SavingsBanner**: "You can save ₹1,155 every month (₹13,860 a year)" in large type + audio play button.
   - **MedicineRow** per item: prescribed brand + price/month → Jan Aushadhi generic + price/month, salt + strength
     shown small, status chips (Matched / No generic / Price unknown / Please confirm).
   - **Disclaimer** always visible: "Confirm with your pharmacist or doctor before switching."
   - "Share" button (Web Share API: text summary).
6. **Kendras**: list of nearest stores (name, address, phone tap-to-call, "Directions" → mapsUrl, new tab).
7. **Error states**: unreadable image (tips: good light, flat page, full prescription in frame), network error, throttled.

## Design requirements
- Mobile-first (360 px wide), large tap targets (≥ 48 px), high contrast, Devanagari renders correctly.
- Accessible: labels on inputs, `aria-live` on progress and results, audio has visible controls.
- Lighthouse mobile: Performance ≥ 85, Accessibility ≥ 95.
- No analytics, no cookies, no login.

## API client rules
- Base URL `process.env.NEXT_PUBLIC_API_URL`. Validate every response with the shared zod schemas.
- `NEXT_PUBLIC_USE_MOCK=1` → return fixtures after a fake 2 s delay (lets frontend build in parallel).

## Prompt for your AI coding agent
```
Read CLAUDE.md and docs/API_CONTRACT.md. Implement Phase 07 from docs/phases/PHASE_07_FRONTEND.md
in web/: Next.js 15 App Router, static export, Tailwind + shadcn/ui, PWA manifest, the single-page
state machine (Home → Preview → Processing → Confirm → Results → Kendras + error states), image
compression before upload, typed API client validated with the shared zod schemas, a mock mode
(NEXT_PUBLIC_USE_MOCK=1) with fixtures copied from the API contract examples, i18n strings for
en/hi/mr/ta/te/bn, and the always-visible pharmacist disclaimer. Mobile-first, accessible, large
tap targets. Run `bun run --cwd web build` and fix all errors. Show me screenshots of each state in mock mode.
```

## Acceptance tests
- [ ] `NEXT_PUBLIC_USE_MOCK=1 bun run --cwd web dev` — whole flow works with fixtures on a phone-size viewport.
- [ ] With the real API URL: photo → results in < 20 s; audio plays; Kendras appear.
- [ ] `bun run --cwd web build` produces `web/out/`.
- [ ] Disclaimer visible on results in every language.
- [ ] Commit.
