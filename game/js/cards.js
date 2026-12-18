// cards.js — the four suits of the Black Water, the deck, and seeded shuffling.
// Suits are told apart by shape and colour, never by text alone:
//   Ember (flame, orange) · Tide (wave, blue) · Thorn (leaf, green) · Star (star, violet)
// Rank 11 in every suit is a Lantern card: worth stealing, worth defending.

export const SUITS = [
  {
    id: 'ember', name: 'EMBER', color: '#ff7a3c', dark: '#c24a12',
    path: 'M32 4 C38 16 50 22 50 38 a18 18 0 1 1 -36 0 C14 26 24 18 27 8 c3 6 6 8 9 9 C34 13 32 8 32 4 Z',
  },
  {
    id: 'tide', name: 'TIDE', color: '#38b6d3', dark: '#14708c',
    path: 'M4 26 Q18 10 32 26 T60 26 L60 36 Q46 50 32 36 T4 36 Z M4 46 Q18 32 32 46 T60 46 L60 54 Q46 66 32 54 T4 54 Z',
  },
  {
    id: 'thorn', name: 'THORN', color: '#4fc96a', dark: '#1f7a38',
    path: 'M50 6 C30 8 14 22 13 44 c-1 8 3 12 9 12 C42 56 54 34 50 6 Z M20 52 C26 38 36 26 47 16 C38 30 29 42 20 52 Z',
  },
  {
    id: 'star', name: 'STAR', color: '#b388ff', dark: '#6d3fc0',
    path: 'M32 3 L39 24 L61 24 L43 37 L50 59 L32 46 L14 59 L21 37 L3 24 L25 24 Z',
  },
];

export const suitById = (id) => SUITS.find((s) => s.id === id);
export const LANTERN_RANK = 11;
export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

/** Inline SVG of a suit glyph, filled with the suit colour. */
export function suitSvg(suit, fill = null) {
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="${suit.path}" fill="${fill ?? suit.color}"/></svg>`;
}

/** A fresh 40-card deck: four suits, ranks 2..11. */
export function buildDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `${suit.id}-${rank}`, suit: suit.id, rank, lantern: rank === LANTERN_RANK });
    }
  }
  return deck;
}

/** Small deterministic RNG (mulberry32) so ?seed= replays a match. */
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(deck, rng) {
  const out = [...deck];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Hand order for display: grouped by suit, high cards first. */
export function sortHand(hand) {
  const order = Object.fromEntries(SUITS.map((s, i) => [s.id, i]));
  return [...hand].sort((a, b) => order[a.suit] - order[b.suit] || b.rank - a.rank);
}

export const cardLabel = (card) =>
  `${card.lantern ? 'Lantern ' : ''}${card.rank} of ${suitById(card.suit).name}`;
