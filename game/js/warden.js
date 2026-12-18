// warden.js — Morrow's brain. A readable opponent: he wins cheaply, dumps
// worthless cards, guards his Lanterns, saves high trumps for the Golden
// Trick, and Surges only when it flips a trick that matters. His tide pips
// telegraph the Surge, so the player can bait it out or play around it.

import { legalCards, trickWinner, other, canAfford, SURGE_BONUS } from './engine.js';

const byRank = (a, b) => a.rank - b.rank;

/** Rough value of holding a card: trumps and Lanterns are treasure. */
function cardValue(state, card) {
  let value = card.rank;
  if (card.suit === state.trump) value += 7;
  if (card.lantern) value += 6;
  return value;
}

function wouldWin(state, card, surge = false) {
  const led = state.played.player;
  if (!led) return null;
  const mine = { card, surge };
  return trickWinner(state, led, mine, 'player') === 'warden';
}

/** Choose Morrow's card (and whether he Surges) for the current state. */
export function chooseWardenCard(state) {
  const legal = legalCards(state, 'warden');
  const led = state.played.player;
  const lastTrick = state.trick === 6;
  const canSurge = canAfford(state, 'warden', 'surge');

  if (!led) return { card: chooseLead(state, legal, lastTrick), surge: false };

  // Following: what is at stake in this trick?
  const lanternAtStake = led.card.lantern;
  const winners = legal.filter((c) => wouldWin(state, c));
  const losers = legal.filter((c) => !wouldWin(state, c));

  if (winners.length > 0) {
    const cheapestWin = [...winners].sort((a, b) => cardValue(state, a) - cardValue(state, b))[0];
    // Win cheaply when a Lantern is on the table, on the Golden Trick, or
    // when the winning card is not precious. Otherwise let cheap tricks go.
    const worthIt = lanternAtStake || lastTrick || cardValue(state, cheapestWin) <= 12 ||
      state.hp.warden <= 8 || led.card.rank >= 9;
    if (worthIt) return { card: cheapestWin, surge: false };
  }

  // Surge to flip a trick that carries a Lantern or ends the round.
  if (canSurge && (lanternAtStake || lastTrick)) {
    const flippable = legal
      .filter((c) => !wouldWin(state, c) && wouldWin(state, c, true))
      .sort((a, b) => cardValue(state, a) - cardValue(state, b))[0];
    if (flippable) return { card: flippable, surge: true };
  }

  // Concede: shed the least valuable card, never gift a Lantern if avoidable.
  const shed = [...(losers.length ? losers : legal)]
    .sort((a, b) => cardValue(state, a) - cardValue(state, b))[0];
  return { card: shed, surge: false };
}

function chooseLead(state, legal, lastTrick) {
  const trumps = legal.filter((c) => c.suit === state.trump).sort(byRank);
  const plain = legal.filter((c) => c.suit !== state.trump);
  const playerVoidKnown = state.peeked; // he cannot see your hand; he guesses from piles

  if (lastTrick) {
    // Golden Trick: lead the strongest card he has.
    return [...legal].sort((a, b) => cardValue(state, b) - cardValue(state, a))[0];
  }
  // Probe with a mid non-trump; keep Lanterns and high trumps back.
  const probes = plain.filter((c) => !c.lantern && c.rank >= 6 && c.rank <= 9).sort(byRank);
  if (probes.length && state.trick < 4) return probes[probes.length - 1];
  // Late round: press with a low trump to drain the player's answers.
  if (trumps.length && state.trick >= 4 && trumps[0].rank <= 7) return trumps[0];
  const safe = plain.filter((c) => !c.lantern).sort(byRank);
  if (safe.length) return safe[Math.floor(safe.length / 2)];
  return [...legal].sort((a, b) => cardValue(state, a) - cardValue(state, b))[0];
}

/** Morrow's table talk: short, smug, and a readable tell of his mood. */
export function wardenLine(state, event) {
  const lines = {
    lead: [
      'The water chooses first, little bearer.',
      'Follow suit, if the tide allows you.',
      'A modest offering. Take it, if you dare.',
    ],
    winTrick: [
      'Down it goes. Everything sinks here.',
      'Your light gutters, bearer.',
      'The Black Water keeps what it catches.',
    ],
    loseTrick: [
      'Hm. The lantern swings your way — for now.',
      'A spark. I have drowned brighter.',
      'You row well. The river is still mine.',
    ],
    lanternStolen: [
      'That lantern was MINE to extinguish!',
      'You would carry light through my water?!',
    ],
    surge: ['The tide itself lends me strength!'],
    lowHp: [
      'No… the lamps… they are coming back…',
      'I have kept this dark for a hundred years!',
    ],
    playerLow: ['Your flame is nearly out, bearer.'],
    roundStart: ['Another round. The tide turns, and so does your luck.'],
  };
  const pool = lines[event] ?? lines.lead;
  return pool[Math.floor(state.rng() * pool.length)];
}

export { other, SURGE_BONUS };
