# TIDEBOUND — Lanterns on the Black Water

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Takoyaki061/make-fun-best-card-game/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Takoyaki061/make-fun-best-card-game/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

A trick-taking card duel against **Morrow, Keeper of the Black Water**, entered in
[make.fun's best card game bounty](https://make.fun/bounty/best-card-game-20261218-0000).

Four suits — **Ember** (flame), **Tide** (wave), **Thorn** (leaf), **Star** — told apart by
shape and colour. Follow the led suit if you can; the trump suit rotates every round as the
tide rises. Every trick costs the loser life, the 11s are **Lantern cards** worth stealing
(they heal and score), and a filling **tide meter** buys abilities: **Peek** at Morrow's
hand, **Swap** a card with the deck, or **Surge** a card by +4. Morrow surges too — watch
his tide pips and bait it out. Crushing margins, Undertow trump plays, streaks and the
Golden Trick all add damage you can plan around. First duellist at 0 ♥ goes under.

## Play

```sh
node serve.ts   # then open http://localhost:8080
```

Static files only, no build step, no network: `game/index.html` plus ES modules under
`game/js/` and one stylesheet. All art is CSS/SVG, all sound is synthesised with WebAudio.

- **Click** a glowing card (or keys **1–7**) to play it
- **P** peek · **X** swap · **S** surge · **H** help · **M** mute
- `?seed=<n>` replays a match; `?shot=table|title|win|loss` are the screenshot states

## Structure

`game/js/cards.js` suits/deck/RNG · `engine.js` rules, damage, tide ·
`warden.js` Morrow's AI and table talk · `render.js` DOM table and cards ·
`audio.js` WebAudio sfx · `shots.js` deterministic screenshot states ·
`main.js` match flow and input. `main.ts` hands `game/` and `screenshots/` in
with the kit's dossier builder in `vendor/makefun-game.ts`.

## License

MIT — see [LICENSE](LICENSE).
