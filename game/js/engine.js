// engine.js — TIDEBOUND rules: match state, legal plays, trick resolution,
// damage, tide and abilities. Pure logic, no DOM: the renderer reads this state,
// the warden AI reasons over it, and screenshot states are built through it.

import { SUITS, buildDeck, makeRng, shuffle, sortHand } from './cards.js';

export const MAX_HP = 24;
export const HAND_SIZE = 7;
export const TIDE_MAX = 6;
export const ABILITY_COSTS = { peek: 2, swap: 3, surge: 3 };
export const SURGE_BONUS = 4;

export function newMatch(seed = Math.floor(Math.random() * 1e9)) {
  const state = {
    seed,
    rng: makeRng(seed),
    phase: 'title', // title | playing | over
    round: 0,
    trick: 0, // tricks completed this round
    trump: null,
    leader: 'player', // who leads the current trick
    turn: 'player', // who must play next
    hands: { player: [], warden: [] },
    deck: [],
    played: { player: null, warden: null }, // { card, surge }
    hp: { player: MAX_HP, warden: MAX_HP },
    lanterns: { player: 0, warden: 0 },
    tide: { player: 0, warden: 0 },
    piles: { player: 0, warden: 0 }, // tricks taken this round
    streak: { who: null, count: 0 },
    peeked: false, // Morrow's hand revealed this round
    surgeArmed: { player: false, warden: false },
    stats: { tricksWon: 0, tricksLost: 0, lanternsTaken: 0, biggestHit: 0 },
    lastTrick: null,
    winner: null,
  };
  return state;
}

/** Deal a new round: trump rotates with the tide, loser of the last round leads. */
export function startRound(state) {
  state.round += 1;
  state.trick = 0;
  state.piles = { player: 0, warden: 0 };
  state.peeked = false;
  state.surgeArmed = { player: false, warden: false };
  state.played = { player: null, warden: null };
  state.lastTrick = null;
  const offset = state.seed % SUITS.length;
  state.trump = SUITS[(offset + state.round - 1) % SUITS.length].id;
  const deck = shuffle(buildDeck(), state.rng);
  state.hands.player = sortHand(deck.slice(0, HAND_SIZE));
  state.hands.warden = sortHand(deck.slice(HAND_SIZE, HAND_SIZE * 2));
  state.deck = deck.slice(HAND_SIZE * 2);
  state.leader = state.round % 2 === 1 ? 'player' : 'warden';
  state.turn = state.leader;
  state.phase = 'playing';
  return state;
}

export const other = (who) => (who === 'player' ? 'warden' : 'player');

/** Cards `who` may legally play right now: follow the led suit if able. */
export function legalCards(state, who) {
  const hand = state.hands[who];
  const led = state.played[other(who)];
  if (!led) return [...hand];
  const following = hand.filter((c) => c.suit === led.card.suit);
  return following.length > 0 ? following : [...hand];
}

export const isLegal = (state, who, card) =>
  legalCards(state, who).some((c) => c.id === card.id);

/** Effective rank with a Surge applied. */
export const effectiveRank = (played) => played.card.rank + (played.surge ? SURGE_BONUS : 0);

/**
 * Who takes a completed trick. Trump beats non-trump; otherwise the higher
 * card of the led suit wins and an off-suit card can never take it.
 */
export function trickWinner(state, leadPlayed, followPlayed, leader) {
  const lead = leadPlayed.card;
  const follow = followPlayed.card;
  const leadTrump = lead.suit === state.trump;
  const followTrump = follow.suit === state.trump;
  if (followTrump && !leadTrump) return other(leader);
  if (leadTrump && !followTrump) return leader;
  if (follow.suit !== lead.suit) return leader;
  return effectiveRank(followPlayed) > effectiveRank(leadPlayed) ? other(leader) : leader;
}

/**
 * Damage and flavour for a resolved trick. Base 2, plus named bonuses the
 * player can plan around: Crushing, Undertow, Streak, Lantern, Golden Trick.
 */
export function trickDamage(state, winner, leadPlayed, followPlayed) {
  const winPlayed = winner === state.leader ? leadPlayed : followPlayed;
  const losePlayed = winner === state.leader ? followPlayed : leadPlayed;
  const notes = [];
  let damage = 2;
  const margin = effectiveRank(winPlayed) - effectiveRank(losePlayed);
  if (winPlayed.card.suit === losePlayed.card.suit && margin >= 5) {
    damage += 1; notes.push('Crushing margin +1');
  }
  if (
    winPlayed.card.suit === state.trump && losePlayed.card.suit !== state.trump &&
    winPlayed.card.rank <= 5 && losePlayed.card.rank >= 9
  ) {
    damage += 1; notes.push('Undertow! A low trump drowns a giant +1');
  }
  const lanternsInTrick = [leadPlayed.card, followPlayed.card].filter((c) => c.lantern).length;
  if (lanternsInTrick > 0) {
    damage += lanternsInTrick;
    notes.push(`Lantern captured +${lanternsInTrick}`);
  }
  if (state.streak.who === winner && state.streak.count >= 2) {
    damage += 1; notes.push(`Streak of ${state.streak.count + 1} +1`);
  }
  if (state.trick === HAND_SIZE - 1) {
    damage += 2; notes.push('Golden Trick +2');
  }
  if (winner === 'warden' && state.round >= 3) {
    damage += 1; notes.push('The water turns: Morrow +1');
  }
  return { damage, notes, lanternsInTrick };
}

/**
 * Play a card for `who`. Returns a resolution object when the trick completes,
 * otherwise null. Mutates state; the caller animates from the result.
 */
export function playCard(state, who, cardId) {
  const hand = state.hands[who];
  const index = hand.findIndex((c) => c.id === cardId);
  if (index === -1) throw new Error(`card ${cardId} not in ${who} hand`);
  const [card] = hand.splice(index, 1);
  const surge = state.surgeArmed[who];
  state.surgeArmed[who] = false;
  state.played[who] = { card, surge };

  const foe = other(who);
  if (!state.played[foe]) {
    state.turn = foe;
    return null;
  }

  const leader = state.leader;
  const leadPlayed = state.played[leader];
  const followPlayed = state.played[other(leader)];
  const winner = trickWinner(state, leadPlayed, followPlayed, leader);
  const loser = other(winner);
  const { damage, notes, lanternsInTrick } = trickDamage(state, winner, leadPlayed, followPlayed);

  state.hp[loser] = Math.max(0, state.hp[loser] - damage);
  state.lanterns[winner] += lanternsInTrick;
  if (lanternsInTrick > 0) {
    state.hp[winner] = Math.min(MAX_HP, state.hp[winner] + lanternsInTrick);
  }
  state.piles[winner] += 1;
  // Tide: the loser is pulled under (+1), winning with trump rides it (+1).
  state.tide[loser] = Math.min(TIDE_MAX, state.tide[loser] + 1);
  const winCard = state.played[winner].card;
  if (winCard.suit === state.trump) {
    state.tide[winner] = Math.min(TIDE_MAX, state.tide[winner] + 1);
  }
  state.streak = state.streak.who === winner
    ? { who: winner, count: state.streak.count + 1 }
    : { who: winner, count: 1 };
  if (winner === 'player') {
    state.stats.tricksWon += 1;
    state.stats.lanternsTaken += lanternsInTrick;
    state.stats.biggestHit = Math.max(state.stats.biggestHit, damage);
  } else {
    state.stats.tricksLost += 1;
  }
  state.trick += 1;
  const resolution = {
    winner, loser, damage, notes, lanternsInTrick,
    played: { player: state.played.player, warden: state.played.warden },
    roundOver: state.trick >= HAND_SIZE,
    matchOver: state.hp.player <= 0 || state.hp.warden <= 0,
  };
  state.lastTrick = resolution;
  if (resolution.matchOver) {
    state.phase = 'over';
    state.winner = state.hp.warden <= 0 ? 'player' : 'warden';
  }
  return resolution;
}

/** Clear the table after a trick and hand the lead to its winner. */
export function nextTrick(state, resolution) {
  state.played = { player: null, warden: null };
  state.leader = resolution.winner;
  state.turn = resolution.winner;
}

export function canAfford(state, who, ability) {
  return state.tide[who] >= ABILITY_COSTS[ability];
}

/** Spend tide on an ability. Peek and Surge arm immediately; Swap needs a card. */
export function useAbility(state, who, ability) {
  if (!canAfford(state, who, ability)) return false;
  if (ability === 'peek' && state.peeked) return false;
  if (ability === 'surge' && state.surgeArmed[who]) return false;
  state.tide[who] -= ABILITY_COSTS[ability];
  if (ability === 'peek') state.peeked = true;
  if (ability === 'surge') state.surgeArmed[who] = true;
  return true;
}

/** Swap one of `who`'s cards with the top of the deck (tide already spent by caller flow). */
export function swapCard(state, who, cardId) {
  const hand = state.hands[who];
  const index = hand.findIndex((c) => c.id === cardId);
  if (index === -1 || state.deck.length === 0) return null;
  const [given] = hand.splice(index, 1);
  const taken = state.deck.shift();
  hand.push(taken);
  state.hands[who] = sortHand(hand);
  state.deck.push(given);
  return { given, taken };
}
