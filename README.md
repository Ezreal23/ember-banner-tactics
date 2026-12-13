# ⚑ Ember Banner

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Ezreal23/ember-banner-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Ezreal23/ember-banner-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A turn-based tactics game in two maps. Four heroes — Bram the knight,
Lyra the archer, Cinder the ember mage, Mira the cleric — retake a
river ford and then the Ashen Keep from raiders who would rather keep
both. Every unit acts in one visible initiative order; terrain is the
plan (forest cover, hill range, a bridge everyone must cross), and a
damage forecast tells you exactly what a strike will do — damage, hit
chance, crit, and the counterattack — before you commit.

## How to play

Open `game/index.html` in a desktop browser, or run `node serve.ts`
and visit http://localhost:8080. No build step, no network, no image
assets — every figure and pine tree is drawn with canvas paths.

| Input | Action |
|---|---|
| Click a blue tile | Move the acting hero (blue = movement reach) |
| Click a bracketed enemy | Attack (red = attack range; hover for the forecast) |
| `Q` or the ability button | Use the hero's ability, then click a target |
| `Space` | Wait (end this hero's turn) |
| `Tab` | Inspect the next hero |
| Arrow keys + `Enter` | Move the cursor and confirm, no mouse needed |
| `Esc` | Cancel ability targeting |
| `R` / `M` | Restart the campaign / mute |

Heroes act in the initiative order shown in the strip at the top,
mixed in with the enemies — the gold **NOW** chip is who acts next.
A hero may move then attack, attack without moving, use an ability,
or wait. Defenders counterattack if they survive and can reach back.

## The heroes

- **Bram, Knight** — move 4, range 1, HP 32. *Cleave* strikes every
  adjacent enemy; allies beside him take 1 less damage.
- **Lyra, Archer** — move 5, range 2–3, HP 21. *Piercing Shot* reaches
  4 tiles and ignores forest cover. Useless up close: keep her back.
- **Cinder, Ember Mage** — move 4, range 1–2, HP 19. *Ember Nova*
  blasts a plus-shaped area for 8. Punishes enemies who clump.
- **Mira, Cleric** — move 5, range 1, HP 23. *Mend* heals an ally
  within 3 tiles for 13.

Enemies: raiders charge, skirmishers circle round to your cleric,
hexers curse from two tiles away, brutes soak hits, and Captain Varg
holds the keep with 40 HP.

## Terrain

| Tile | Effect |
|---|---|
| Pine Forest | −20% to be hit, +2 DEF, costs 2 movement |
| High Hill | +2 ATK, +1 range for bows/spells, +1 DEF, costs 2 |
| River / Keep Wall | Impassable — cross at the bridge, funnel at gates |
| Rubble | −10% to be hit, +1 DEF, costs 2 |
| Ember Banner | +2 DEF while you hold it |

## Design notes

- **Forecast as contract.** Hovering a target shows damage, hit %,
  crit % and the counter, with the terrain reasons spelled out
  ("Pine Forest cover −20% hit"). When a shot misses, the battle log
  says why. Positioning decisions are informed, never guessed.
- **One queue, no hidden phases.** Initiative mixes both sides, so
  "kill the hexer before his turn" is a real, readable plan.
- **Enemy AI with intent.** Each enemy scores every reachable tile
  against every hero it could hit — expected damage, kill bonus,
  wounded-target preference, counterattack risk, cover and high
  ground — and advances on the nearest (or weakest) hero otherwise.
- **Deterministic.** All rolls come from a seeded RNG; add `?seed=N`
  to replay the same battle. `?shot=cover|move|attack|victory` shows
  the four screenshot scenes.
- **Two maps that end.** Clear Ember Ford and the banner's blessing
  restores your heroes (the fallen return at half health) for the
  Ashen Keep. Win or lose, the campaign concludes with a banner and
  your stats.

## Source layout

`game/src/` is split by job: `seeded-rng`, `board-terrain` (maps and
terrain rules), `units-and-classes`, `pathfinding` (movement reach
and attack rings), `combat-and-abilities` (forecasts and resolution),
`enemy-ai`, `game-state` (initiative and win/lose), `audio-bleeps`
(WebAudio, no assets), `render-battlefield`, `render-hud`, and
`input-and-turns`. The logic files are DOM-free, so
`node tools/verify-game.mjs` asserts the rules headlessly — terrain
costs, blocking, forecast math, abilities, AI legality, full
simulated campaigns, and seed determinism.
