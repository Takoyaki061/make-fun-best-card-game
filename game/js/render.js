// render.js — builds the DOM table from engine state: parchment cards with
// suit glyphs, card backs with the lantern motif, HUD bars, tide pips,
// floating damage numbers and ember/rain flourishes.

import { SUITS, suitById, suitSvg, cardLabel } from './cards.js';
import { MAX_HP, TIDE_MAX, HAND_SIZE } from './engine.js';

const $ = (id) => document.getElementById(id);

/** One face-up card element. `opts`: keyHint, classes, surge badge. */
export function cardElement(card, opts = {}) {
  const suit = suitById(card.suit);
  const el = document.createElement(opts.button ? 'button' : 'div');
  el.className = `card suit-${card.suit}${card.lantern ? ' lantern-card' : ''} ${opts.classes ?? ''}`;
  el.style.setProperty('--suit', suit.color);
  el.style.setProperty('--suit-dark', suit.dark);
  el.dataset.cardId = card.id;
  el.setAttribute('aria-label', cardLabel(card));
  el.innerHTML = `
    ${card.lantern ? '<span class="lantern-glow"></span>' : ''}
    <span class="corner"><span class="rank">${card.rank}</span>${suitSvg(suit)}</span>
    <span class="pip">${card.lantern ? '<span style="font-size:56px">🏮</span>' : suitSvg(suit)}</span>
    <span class="suit-name">${card.lantern ? 'LANTERN' : suit.name}</span>
    ${opts.keyHint ? `<span class="key-hint">${opts.keyHint}</span>` : ''}
    ${opts.surge ? '<span class="surge-badge">⚡ +4 SURGE</span>' : ''}`;
  return el;
}

/** A face-down card: deep-water back, gold lantern. */
export function cardBackElement(opts = {}) {
  const el = document.createElement('div');
  el.className = `card back ${opts.classes ?? ''}`;
  el.innerHTML = '<span class="back-lantern">🏮</span><span class="back-word">TIDEBOUND</span>';
  return el;
}

/** The four Lantern cards fanned on the title screen. */
export function renderTitleFan() {
  const fan = $('title-fan');
  fan.innerHTML = '';
  SUITS.forEach((suit, i) => {
    const card = cardElement({ id: `fan-${suit.id}`, suit: suit.id, rank: 11, lantern: true });
    card.style.transform = `rotate(${(i - 1.5) * 9}deg) translateY(${Math.abs(i - 1.5) * 10}px)`;
    card.style.animationDelay = `${i * 0.35}s`;
    fan.appendChild(card);
  });
}

export function renderHelpSuits() {
  $('help-suits').innerHTML = SUITS.map((suit) =>
    `<span class="suit-chip" style="--suit:${suit.color};--suit-dark:${suit.dark}">${suitSvg(suit)}${suit.name}</span>`,
  ).join('');
}

function tidePips(el, value) {
  el.innerHTML = Array.from({ length: TIDE_MAX }, (_, i) =>
    `<i class="${i < value ? 'on' : ''}"></i>`).join('');
}

export function renderHud(state) {
  const trump = suitById(state.trump);
  $('trump-banner').innerHTML =
    `${suitSvg(trump)} TRUMP&nbsp;·&nbsp;${trump.name} <span style="font-weight:normal;font-size:14px">the tide rises</span>`;
  $('trump-banner').style.borderColor = trump.color;
  $('round-line').textContent =
    `Round ${state.round} · Trick ${Math.min(state.trick + 1, HAND_SIZE)} of ${HAND_SIZE}` +
    (state.trick === HAND_SIZE - 1 ? ' · ★ GOLDEN TRICK' : '');
  for (const who of ['player', 'warden']) {
    $(`${who}-hp`).textContent = state.hp[who];
    const fill = $(`${who}-hp-fill`);
    fill.style.width = `${(state.hp[who] / MAX_HP) * 100}%`;
    fill.classList.toggle('low', state.hp[who] <= 6);
    $(`${who}-lanterns`).textContent = state.lanterns[who];
    tidePips($(`${who}-tide`), state.tide[who]);
    const pile = $(`${who}-pile`);
    pile.textContent = state.piles[who] > 0 ? `🂠 ×${state.piles[who]}` : '·';
    pile.dataset.label = who === 'player' ? 'YOUR TRICKS' : 'HIS TRICKS';
  }
  $('deck-count').textContent = state.deck.length;
}

/**
 * Render both hands. Player cards get legal/illegal shading and click
 * handlers via `onCard`; Morrow's are backs unless peeked.
 */
export function renderHands(state, { legalIds, interactive, swapArmed, onCard, dealt = false }) {
  const wardenHand = $('warden-hand');
  wardenHand.innerHTML = '';
  state.hands.warden.forEach((card, i) => {
    const el = state.peeked
      ? cardElement(card, { classes: dealt ? 'dealt' : '' })
      : cardBackElement({ classes: dealt ? 'dealt' : '' });
    el.style.setProperty('--deal-delay', `${i * 0.07}s`);
    el.style.transform = `rotate(${(i - (state.hands.warden.length - 1) / 2) * 2.2}deg)`;
    wardenHand.appendChild(el);
  });

  const playerHand = $('player-hand');
  playerHand.innerHTML = '';
  state.hands.player.forEach((card, i) => {
    const legal = legalIds.has(card.id);
    const classes = [
      dealt ? 'dealt' : '',
      interactive && legal ? 'playable legal' : '',
      interactive && !legal ? 'illegal' : '',
      swapArmed ? 'swap-target' : '',
    ].join(' ');
    const el = cardElement(card, { button: true, classes, keyHint: interactive ? i + 1 : null });
    el.style.setProperty('--deal-delay', `${0.15 + i * 0.07}s`);
    if (onCard) el.addEventListener('click', () => onCard(card, el));
    playerHand.appendChild(el);
  });
}

/** The two cards in the middle of the felt, winner glowing once resolved. */
export function renderTrick(state, resolution = null) {
  for (const who of ['player', 'warden']) {
    const slot = $(`slot-${who}`);
    slot.querySelectorAll('.card').forEach((n) => n.remove());
    const played = state.played[who];
    if (!played) continue;
    const classes = resolution
      ? (resolution.winner === who ? 'trick-winner' : 'trick-loser')
      : '';
    slot.appendChild(cardElement(played.card, { classes, surge: played.surge }));
  }
}

export function setVerdict(html) { $('trick-verdict').innerHTML = html; }
export function setPrompt(html) { $('prompt-line').innerHTML = html; }

let speechTimer = null;
export function speak(text, holdMs = 3400) {
  const box = $('speech');
  $('speech-text').textContent = `“${text}”`;
  box.classList.remove('hidden');
  clearTimeout(speechTimer);
  speechTimer = setTimeout(() => box.classList.add('hidden'), holdMs);
}

export function showBanner(title, sub, holdMs = 1700) {
  const banner = $('banner');
  $('banner-title').textContent = title;
  $('banner-sub').textContent = sub;
  banner.classList.remove('hidden');
  return new Promise((resolve) => setTimeout(() => {
    banner.classList.add('hidden');
    resolve();
  }, holdMs));
}

/** Floating -4 ♥ / +1 ♥ over a fighter's HUD panel. */
export function floatNumber(who, text, kind = 'damage') {
  const panel = $(`hud-${who}`).getBoundingClientRect();
  const el = document.createElement('div');
  el.className = `float-num ${kind === 'heal' ? 'heal' : ''}`;
  el.textContent = text;
  el.style.left = `${panel.left + panel.width * (0.35 + Math.random() * 0.3)}px`;
  el.style.top = `${panel.bottom - 6}px`;
  $('fx-layer').appendChild(el);
  setTimeout(() => el.remove(), 1300);
}

export function hurtPanel(who) {
  const panel = $(`hud-${who}`);
  panel.classList.remove('hurt');
  void panel.offsetWidth;
  panel.classList.add('hurt');
}

/** Rising lantern embers for a win; cold rain for a loss. */
export function endFlourish(won) {
  const layer = $('fx-layer');
  for (let i = 0; i < (won ? 70 : 90); i++) {
    const el = document.createElement('div');
    if (won) {
      const size = 4 + Math.random() * 9;
      el.className = 'ember';
      el.style.width = el.style.height = `${size}px`;
      el.style.left = `${Math.random() * 100}%`;
      el.style.bottom = `${Math.random() * 18}%`;
      el.style.setProperty('--sway', `${(Math.random() - 0.5) * 160}px`);
      el.style.animationDuration = `${2.6 + Math.random() * 3}s`;
      el.style.animationDelay = `${Math.random() * 1.6}s`;
    } else {
      el.className = 'rain-drop';
      el.style.left = `${Math.random() * 108}%`;
      el.style.top = '-8%';
      el.style.animationDuration = `${0.9 + Math.random() * 0.7}s`;
      el.style.animationDelay = `${Math.random() * 2.4}s`;
    }
    layer.appendChild(el);
    setTimeout(() => el.remove(), 7000);
  }
}

export function showScreen(name) {
  for (const id of ['title-screen', 'table-screen', 'end-screen']) {
    $(id).classList.toggle('hidden', id !== `${name}-screen`);
  }
}
