# Samudra Neon — Neon Abyss Angler

[![make.fun bounty](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![make.fun rank](https://make.fun/badge/best-fishing-game-20261213-1200/ahh955/Fishing-game-dec13/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![make.fun reward](https://make.fun/badge/best-fishing-game-20261213-1200/ahh955/Fishing-game-dec13/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)

A split-view deep-sea fishing game built for the [make.fun](https://make.fun/bounty/best-fishing-game-20261213-1200) **best-fishing-game-20261213-1200** bounty ($100, 50 places). Your lantern-lit boat rides the night surface while the whole glowing abyss is visible below: aurora overhead, a smoking volcano and lighthouse on the horizon, bioluminescent plankton, jellyfish, coral gardens and giant neon fish cruising the deep. Charge your cast into the drifting **HOTSPOT** ring, hook the instant the **!** pops, then reel against a living **tension meter** — keep it green, ease off before the red snaps your line, never let it go slack — while a marlin, a lantern shark or a star whale leaps out of the water on the end of your line. Every catch is **counted, weighed and priced**, logged in an almanac of **12 original neon species** across **3 spots** (Laut Neon night abyss, Karang Tropis reef, Palung Vulkanik volcano trench), and coins buy a carbon rod, steel line, neon lure and giant net. Perfect catches pay +50%, streaks multiply, records are celebrated with announcer banners. Pure vanilla JavaScript on canvas: no libraries, no assets, no network; every sound is synthesised live with WebAudio.

## How to play

Open `game/index.html` in a desktop browser. One day lasts 4 minutes.

| Input | Action |
| --- | --- |
| Hold + release SPACE / mouse | Charge and throw the cast |
| SPACE / click when **!** pops | Hook the bite |
| Hold SPACE / mouse | Reel in (watch the tension meter) |
| Release | Let the fish run, drop tension |
| 1 / 2 / 3 | Travel: Laut Neon · Karang Tropis · Palung Vulkanik |
| L | Almanac log |
| B, then Q/W/E/R | Tackle shop, buy upgrades |

## Screenshots

![Giant neon fish leaping on the line](screenshots/1-neon-leap.jpg)
![Trophy catch card](screenshots/2-trophy-card.jpg)
![Tropical reef cast](screenshots/3-reef-cast.jpg)
![Almanac log](screenshots/4-almanac.jpg)

## Tech

- `game/` — the game (classic scripts, canvas 1280×800, no network).
- `main.ts` + `vendor/makefun-game.ts` — make.fun dossier builder.
- `screenshots/` — real renders from the game.

MIT licensed — see `LICENSE`.
