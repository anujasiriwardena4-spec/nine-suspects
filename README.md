# Nine Suspects

A daily detective logic puzzle. Nine suspects stand in a photograph, witnesses each say one thing about the culprit, and some of them are lying. Work out who did it.

- **Daily case**: same for everyone, two accusations.
- **Practice**: six difficulty tiers, unrated.
- **Ranked ladder**: sign in, start at 1000, climb to Sherlock (2000). One accusation per case, cases picked near your rating.
- **Live leaderboard**.

Live at https://ninesuspects.vercel.app

## How it works

- `api/_lib/engine.js` generates a case from a seed and keeps it only if exactly one story (culprit plus set of liars) fits every statement. `api/_lib/story.js` writes the backstory and statement text.
- Answers stay on the server. The browser gets the case and never the culprit or the liars.
- Accounts, ratings and the leaderboard use Upstash Redis (env `KV_REST_API_URL` / `KV_REST_API_TOKEN` or `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`). Without it, daily and practice still work and the ladder shows as opening soon.
- No dependencies. Vercel serverless functions in `api/`, static client in the repo root.
- Design notes and known limits: `docs/DESIGN.md`.

## Tests

```
node tests/engine.test.js 40     # every generated case has exactly one solution and every statement means what it says
node tests/api.test.js           # accounts, ranked, daily, leaderboard over real HTTP
NODE_PATH=$(npm root -g) node tests/ui.test.js   # browser test (Playwright + Chromium)
node tools/dev-server.js 3000    # run the whole thing locally with an in-memory database
```
