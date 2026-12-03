# Nexus Omni

**An AI-assisted content operations console for a news/media outlet:** monitor signals, draft with an LLM, generate visuals, stage content for review, publish to WordPress and cross-post to social networks — in one React app with a Firebase back end.

React 18 + TypeScript + Vite + Tailwind, Firebase (Firestore rules + Cloud Functions), Google Gemini.

## Modules (`modules/`)

| Module | Purpose |
|---|---|
| **Radar** | Signal ingestion from Google News RSS and other sources, scoring and sparkline trend micro-charts to spot what to cover |
| **Media Studio** | AI image/prompt workflow (hand-off to several image generators, Gemini prompting) |
| **Staging** | Review queue: edit, approve and schedule AI-drafted pieces |
| **Social Connect** | Share targets for X/Twitter, Facebook, Instagram, TikTok, YouTube |
| **Stats** | Operational dashboard |
| **Setup** | Credentials/connection settings (kept client-side) |

Core: `core/NexusContext.tsx` (global state/context), `services/` (`brain.ts` Gemini calls, `ingestion.ts` RSS capture, `wordpress.ts` WP REST publishing, `share.ts`, `imageGen.ts`, `api.ts`), `functions/` (Cloud Functions, e.g. a Custom Search proxy keeping the key server-side), `firestore.rules`.

## Run

```bash
npm install
cp .env.example .env.local   # set VITE_GEMINI_API_KEY
npm run dev
```

For the Cloud Function set `GOOGLE_SEARCH_KEY` in the function environment. No keys are committed.

> Scope note: the local scraping/automation server and browser-profile tooling from the private project are intentionally excluded from this public copy.

## License

MIT — see [LICENSE](LICENSE).
