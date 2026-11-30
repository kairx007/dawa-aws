# Dawa Saathi — web app

Next.js 15 (App Router) static export → `web/out/`, Tailwind CSS v4. One page, one React state machine:
**Home → Preview → Processing → (Confirm) → Results + Kendras**, with error states.

```bash
bun run --cwd web dev                 # http://localhost:3000 (mock mode if NEXT_PUBLIC_API_URL is empty)
bun run --cwd web build               # static export into web/out/
```

## Environment
| Variable | Meaning |
|---|---|
| `NEXT_PUBLIC_API_URL` | API Gateway URL ending in `/v1`. Empty → mock mode. |
| `NEXT_PUBLIC_USE_MOCK` | `1` = use fixtures from `src/lib/mock.ts` (2 s fake delay) |

The API's CORS allows `http://localhost:3000`; use that port when pointing at the real API locally.

## Mock mode shortcuts (demo + screenshots)
`?state=processing | confirm | results | unreadable | busy | offline` jumps straight to a screen.
Choosing a photo whose file name contains `blank` → unreadable error, `busy` → throttled error.
`public/demo.mp3` is a real Polly (Kajal, hi-IN) reading of the mock summary.

## Notes
- All responses are validated with the shared zod schemas (`@ds/shared`); errors map to friendly, translated states.
- Photos are compressed in the browser (≤ 1 MB, ≤ 1568 px, JPEG) before the presigned PUT.
- UI strings for hi, en, mr, ta, te, bn live in `src/lib/i18n.ts`. **mr / ta / te / bn need native-speaker review.**
- The pharmacist/doctor disclaimer is visible on every screen in every language.
- No analytics, cookies or login.
