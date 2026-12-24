# Nine Suspects: design (v2)

## Why
v1 was too easy: you pressed buttons and a witness told you a trait. v2 is a logic puzzle with a story. Players must reason,
there is a ranked ladder (MMR) with sign-in, and a live leaderboard.

## The puzzle
- A case has a backstory, nine named suspects in a 3x3 photograph, and 5 to 8 witnesses.
- Every witness makes one statement about the culprit: looks (coat, hair, hat, glasses, what they carry), position
  (row, column, beside, directly behind/in front/left/right of someone, same trait as someone, counts along a line),
  who it was or was not, or about other witnesses ("Pryce is lying", "exactly one of A and B is lying").
- The case file says exactly how many witnesses lie (0 to 4). Honest statements are true, lies are false.
- The generator keeps a case only if exactly ONE world (culprit + set of liars) fits every statement. This is verified by
  `tests/engine.test.js`, which also re-reads every statement from its English text with an independent parser and checks it
  means what the logic says in every possible world.
- No auto-checker in the UI: the player gets a notebook (cross off suspects, mark witnesses trusted/doubted) and must reason.

## Difficulty and MMR
- Case rating (about 700 to 2700) comes from: number of liars, number of witnesses, cross-statements, relational statements,
  how many statements are essential, and how many liar sets survive the cross-statements alone. It is an estimate.
- MMR is Elo against the case rating. Start 1000, floor 100. Score 1 (solved first try), 0.5 (solved on the 2nd try, daily
  only), 0 (failed or gave up). K = 48 for the first 20 games, then 32. 2000 = Sherlock.
- Ranked: one accusation, a case near your rating. Daily: 2 tries, same case for everyone, rated once per day for signed-in
  players. Practice: unrated, six tiers.

## Architecture
- Static site (index.html, app.js, style.css, figures.js, rules.js) plus Vercel serverless functions in /api.
- The server generates cases from HMAC-derived seeds, so the answer cannot be derived from a case id. The client never
  receives the culprit, the liars or a solver. Accusations are checked on the server.
- Accounts: username + password (scrypt), HttpOnly signed session cookie, per-IP and per-account rate limits,
  same-origin JSON-only POSTs. Data in Upstash Redis through its REST API (no dependencies).
- Signing and case keys come from NS_SECRET if set, otherwise from the Redis token (a server-only secret).

## Known limits
- Someone determined can write a solver from the statements' English. The ranked path adds a minimum thinking time and rate
  limits; it is a friendly ladder, not tournament-grade anti-cheat.
- Case ratings are estimates from structure, not from player data. Calibrating them from results is a next step.
