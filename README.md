# Pancing Senja — Sunset Angler

[![make.fun bounty](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![make.fun rank](https://make.fun/badge/best-fishing-game-20261213-1200/ahh955/Fishing-game-dec13/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![make.fun reward](https://make.fun/badge/best-fishing-game-20261213-1200/ahh955/Fishing-game-dec13/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)

A golden-hour fishing game built for the [make.fun](https://make.fun/bounty/best-fishing-game-20261213-1200) **best-fishing-game-20261213-1200** bounty ($100, 50 places). Stand on a lantern-lit dock as the sun melts into the lake: charge your cast, watch the bobber, hook the instant it plunges, then reel against a living **tension meter** — keep it in the green, ease off before the red snaps your line, and never let it go slack. Every catch is **counted, weighed and priced**, logged in an almanac of **12 original species** across **3 spots** (sunset lake, mist river, moonlit marsh), and the coins you earn buy better rods, silk line, firefly lures and a landing net in the tackle shop. Streaks pay bonuses; legendary fish fight like they mean it. Pure vanilla JavaScript on canvas: no libraries, no assets, no network; every sound is synthesised live with WebAudio.

## How to play

Open `game/index.html` in a desktop browser. You have one day (4 minutes) per run.

| Input | Action |
| --- | --- |
| Hold + release SPACE / mouse | Charge and throw the cast |
| SPACE / click when **!** pops | Hook the bite |
| Hold SPACE / mouse | Reel in (watch the tension meter) |
| Release | Let the fish run, drop tension |
| 1 / 2 / 3 | Travel: Danau Senja · Sungai Pagi · Rawa Malam |
| L | Almanac log |
| B | Tackle shop (1–4 or click to buy) |
| M | Mute |

## Screenshots

1. Mid-reel at Danau Senja — a Gabus Senja leaps on the line, tension in the green.
2. Catch card — species, rarity stars, weight and coins, counted in the HUD.
3. Rawa Malam — a cast arcs over moonlit water.
4. The almanac — every species found, best weights, what the day was worth.

## Structure

- `main.ts` — make.fun entrypoint; copies `game/` + `screenshots/` to `/output` and writes `dossier.json`.
- `vendor/makefun-game.ts` — official kit library, copied unchanged.
- `game/` — the static game (`index.html` + classic scripts under `game/src/`).
- `screenshots/` — four real renders of the game's own code at 1280×800.

MIT licensed. All art, names and sounds are original.
