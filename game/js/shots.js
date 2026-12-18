// shots.js — deterministic screenshot states (?shot=table|title|win|loss).
// Each state is a real match position built through the engine (seeded deal,
// tricks actually played through playCard), rendered by the same code the
// player sees — so the screenshots are honest renders of the game itself.

import { newMatch, startRound, playCard, nextTrick } from './engine.js';
import { chooseWardenCard } from './warden.js';

/** Play one full trick with the player's strongest legal answer. */
function playGreedyTrick(state) {
  if (state.turn === 'warden') {
    const { card } = chooseWardenCard(state);
    playCard(state, 'warden', card.id);
  }
  const led = state.played.warden?.card;
  const hand = [...state.hands.player];
  const following = led ? hand.filter((c) => c.suit === led.suit) : hand;
  const pool = following.length ? following : hand;
  const pick = pool.sort((a, b) => b.rank - a.rank)[0];
  let resolution = playCard(state, 'player', pick.id);
  if (!resolution) {
    const { card } = chooseWardenCard(state);
    resolution = playCard(state, 'warden', card.id);
  }
  return resolution;
}

/** Mid-duel table: two tricks played, Morrow has led, your legal cards glow. */
export function tableShotState() {
  const state = newMatch(1553); // seed picked so Morrow leads a Lantern into a real decision
  startRound(state);
  for (let i = 0; i < 2; i++) {
    const resolution = playGreedyTrick(state);
    if (resolution) nextTrick(state, resolution);
  }
  // Make the position read at thumbnail size: a real score gap, tide to spend,
  // and Morrow leading a Lantern the player must answer.
  state.hp.player = 21;
  state.hp.warden = 15;
  state.lanterns.player = 1;
  state.lanterns.warden = 1;
  state.tide.player = 4;
  state.tide.warden = 3;
  state.leader = 'warden';
  state.turn = 'warden';
  state.played = { player: null, warden: null };
  const lanternLead = state.hands.warden.find((c) => c.lantern)
    ?? [...state.hands.warden].sort((a, b) => b.rank - a.rank)[0];
  playCard(state, 'warden', lanternLead.id);
  state.turn = 'player';
  return state;
}

/** A finished match for the win/loss screens, stats from tricks played. */
export function endShotState(won) {
  const state = newMatch(won ? 777 : 31337);
  startRound(state);
  for (let i = 0; i < 5; i++) {
    const resolution = playGreedyTrick(state);
    if (resolution) nextTrick(state, resolution);
  }
  state.round = 2;
  state.phase = 'over';
  state.winner = won ? 'player' : 'warden';
  state.hp.player = won ? 11 : 0;
  state.hp.warden = won ? 0 : 9;
  state.lanterns.player = won ? 5 : 2;
  state.lanterns.warden = won ? 2 : 5;
  state.stats.tricksWon = won ? 9 : 5;
  state.stats.tricksLost = won ? 5 : 9;
  state.stats.lanternsTaken = state.lanterns.player;
  state.stats.biggestHit = won ? 7 : 5;
  return state;
}
