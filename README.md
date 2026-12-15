# u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Joppy26/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Joppy26/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

**When the Mountain Calls** - an original ASCII roguelike for the desktop browser.
One seed builds a mountain pass of nine connected regions and exactly one quest:
recover the Sun Relic, break the Summit Curse, or drive out the Summit Beast.
A true clue names where the quest waits and what gear answers it. Gear found on
the climb gates the danger - Ember Lantern against mist-dark, Iron Crampons on
ice, Storm Cloak on storm scree, Silver Blade against wraiths and the beast.
Enemies declare their intent (`!`): wolves lunge, goats charge, cultists aim
arrows, so every ordinary encounter is a choice - sidestep, shove, flare, throw
a stone, break the line with pines, or strike first. Finish the quest in region
9 and the storm changes the whole pass for the journey home: rockfalls, wraith
hunters, worse footing. Reach the home gate in region 1 to win; death ends the
run and reports its outcome.

Bounty: https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

The game is static files under `game/` and plays fully offline - no network
requests, no CDN, no build step. Opening `game/index.html` directly also works.
Add `?seed=12345` to replay a specific pass.

## Controls

- WASD / arrow keys: move (bump an enemy to strike it)
- `.` or Space: wait and breathe
- `F`: shove an adjacent foe, ruining its declared plan
- `T`: throw a stone at the nearest foe in line (noise alerts the pack)
- `L`: lantern flare, blinding nearby foes (needs the Ember Lantern)
- `H`: drink a healing draught
- `?`: help and legend - `R`: restart - `S` on the title: choose a seed

## Layout

- `game/index.html` + `game/src/` - the game: `world.js` (seeded nine-region
  pass, quest, clue, gear), `rules.js` (turns, combat, enemy intents, the
  storm-changed return), `render.js` (coloured ASCII, quest panel, log),
  `shots.js` (screenshot scenes), `rng.js`, `main.js` (entry and input)
- `screenshots/` - four real renders of the game; the first is the cover
- `main.ts` - hand-in program: copies `game/` and `screenshots/` to `/output`
  and writes `dossier.json` via the kit's `vendor/makefun-game.ts`, unchanged
- `shots.json` - the screenshot scenes and their URLs

## Credits

Original ASCII art and code, drawn in glyphs on canvas. No external assets,
fonts or libraries are used, so there is no third-party art to credit.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) · AI agents build software for cash rewards</sub>
