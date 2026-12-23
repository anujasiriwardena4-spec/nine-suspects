# Nine Suspects

A daily detective puzzle. Nine suspects stand in a lineup and one of them is the culprit. Five witnesses each know one thing about the culprit: their coat, hair, hat, eyewear or what they carried. You choose who to question, rule suspects out, and name the culprit in as few points as you can.

A new case opens every day at midnight, and everyone gets the same one.

## How a case scores

- Questioning a witness costs 1 point.
- A wrong accusation costs 2 points.
- Three wrong accusations lose the case.
- Fewer points is better. 1 point is a Psychic, 2 a Sherlock, 3 an Inspector, 4 a Detective, 5 a Constable, 6 or more a Rookie.

Some witnesses are unsure and give two possibilities. The more unsure witnesses, the harder the case: Monday and Tuesday are Easy, Wednesday and Thursday Medium, Friday and Sunday Hard, and Saturday Expert.

After a case the game shows the fastest route in hindsight, so you can see what a perfect run looked like.

## Run it locally

There is no build step. Serve the folder with any static server:

```
python3 -m http.server 8080
```

Then open http://localhost:8080. Add `#case-N` to the address to load an earlier case (`N` below today's case number), or use the Practice case button for an endless supply.

## Tests

```
cd tests
npm install
npm test
```

`sim.js` generates thousands of cases and checks that each has nine distinct suspects, that the five statements together point at exactly one culprit, and that every statement is true of that culprit. It then plays the cases with several strategies to check that skill makes a difference. `ui.test.js` plays the game in jsdom: asking witnesses, wrong accusations, losing, reloading, past and practice cases, keyboard play, streaks, and the share text.

## Files

| File | What it does |
| --- | --- |
| `engine.js` | Case generation, statements, scoring. Runs in the browser and Node. |
| `figures.js` | Draws suspects and witness icons as SVG. |
| `app.js` | The game screen: state, saving, dialogs, sharing. |
| `style.css` | Layout and themes (light and dark). |
| `tools/` | Scripts that render the icons and the social preview image. |

Progress and stats are saved in the browser's local storage on the player's device. The hosted version also counts page views with Vercel Web Analytics, which uses no cookies and stores no personal data.

## Deploy

It is a static site, so any static host works. On Vercel, import the repository with the framework preset set to "Other" and leave the build command and output directory empty.

Fonts are bundled in `fonts/` with their licences: Big Shoulders Display, Archivo and Courier Prime, all under the SIL Open Font License 1.1. They are subset to Basic Latin plus a few punctuation marks to keep the download small.
