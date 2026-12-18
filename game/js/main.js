// main.js — TIDEBOUND flow: title → rounds of tricks against Morrow →
// win/loss screens. Owns input (mouse + keyboard), ability arming, the
// warden's turns, banners and table talk. Rules live in engine.js.

import { suitById, cardLabel } from './cards.js';
import {
  newMatch, startRound, legalCards, isLegal, playCard, nextTrick,
  canAfford, useAbility, swapCard, ABILITY_COSTS,
} from './engine.js';
import { chooseWardenCard, wardenLine } from './warden.js';
import {
  renderTitleFan, renderHelpSuits, renderHud, renderHands, renderTrick,
  setVerdict, setPrompt, speak, showBanner, floatNumber, hurtPanel,
  endFlourish, showScreen,
} from './render.js';
import { sfx, ensureAudio, toggleMute, isMuted } from './audio.js';
import { tableShotState, endShotState } from './shots.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let state = null;
let busy = false; // animation / warden turn in progress
let swapArmed = false;

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');

/* ---------------- record (local, best-effort) ---------------- */
function loadRecord() {
  try { return JSON.parse(localStorage.getItem('tidebound-record')) ?? { wins: 0, losses: 0 }; }
  catch { return { wins: 0, losses: 0 }; }
}
function saveRecord(won) {
  try {
    const record = loadRecord();
    record[won ? 'wins' : 'losses'] += 1;
    localStorage.setItem('tidebound-record', JSON.stringify(record));
  } catch { /* private mode: the duel still counts */ }
}
function showRecord() {
  const { wins, losses } = loadRecord();
  $('title-record').textContent = wins + losses > 0
    ? `Your crossings so far: ${wins} won · ${losses} lost to the Black Water.`
    : '';
}

/* ---------------- rendering helpers ---------------- */
function legalIdSet() {
  if (!state || state.turn !== 'player' || state.phase !== 'playing') return new Set();
  return new Set(legalCards(state, 'player').map((c) => c.id));
}

function refresh({ dealt = false } = {}) {
  renderHud(state);
  renderHands(state, {
    legalIds: legalIdSet(),
    interactive: !busy && state.turn === 'player' && state.phase === 'playing',
    swapArmed,
    onCard: onPlayerCard,
    dealt,
  });
  renderTrick(state);
  refreshAbilities();
}

function refreshAbilities() {
  const playing = state && state.phase === 'playing' && !busy;
  $('btn-peek').disabled = !(playing && canAfford(state, 'player', 'peek') && !state.peeked);
  $('btn-swap').disabled = !(playing && canAfford(state, 'player', 'swap') && state.deck.length > 0);
  $('btn-surge').disabled = !(playing && canAfford(state, 'player', 'surge') && !state.surgeArmed.player);
  $('btn-swap').classList.toggle('armed', swapArmed);
  $('btn-surge').classList.toggle('armed', !!state?.surgeArmed.player);
}

function promptForTurn() {
  if (state.phase !== 'playing') return;
  if (swapArmed) {
    setPrompt('⇄ <b>Swap:</b> click one of your cards to exchange it with the deck.');
    return;
  }
  if (state.turn === 'warden') {
    setPrompt('Morrow studies the water…');
    return;
  }
  const led = state.played.warden;
  if (led) {
    const suit = suitById(led.card.suit);
    const mustFollow = state.hands.player.some((c) => c.suit === led.card.suit);
    setPrompt(mustFollow
      ? `Morrow led <b>${cardLabel(led.card)}</b> — follow <b>${suit.name}</b> if you can.`
      : `Morrow led <b>${cardLabel(led.card)}</b> — you hold no ${suit.name}: trump it or shed a card.`);
  } else {
    const trump = suitById(state.trump);
    setPrompt(`Your lead — <b>${trump.name}</b> is trump. ${state.trick === 6 ? '★ Golden Trick: +2 damage!' : 'Choose a card.'}`);
  }
}

/* ---------------- match flow ---------------- */
async function startMatch() {
  ensureAudio();
  const seed = seedParam ? Number(seedParam) : Math.floor(Math.random() * 1e9);
  state = newMatch(seed);
  swapArmed = false;
  showScreen('table');
  await beginRound(true);
}

async function beginRound(first = false) {
  busy = true;
  startRound(state);
  setVerdict('');
  refresh({ dealt: true });
  sfx.deal();
  const trump = suitById(state.trump);
  await showBanner(
    first ? 'THE DUEL BEGINS' : `ROUND ${state.round}`,
    `${trump.name} is trump — the tide rises${state.round >= 3 ? ' · Morrow hits +1 harder' : ''}`,
    1500,
  );
  if (!first) speak(wardenLine(state, 'roundStart'));
  busy = false;
  refresh();
  promptForTurn();
  if (state.turn === 'warden') wardenTurn();
}

async function onPlayerCard(card, el) {
  if (busy || !state || state.phase !== 'playing') return;
  ensureAudio();
  if (swapArmed) {
    swapArmed = false;
    if (useAbility(state, 'player', 'swap')) {
      const { given, taken } = swapCard(state, 'player', card.id);
      sfx.swap();
      setPrompt(`⇄ You traded <b>${cardLabel(given)}</b> for <b>${cardLabel(taken)}</b>.`);
      refresh();
      await wait(650);
      promptForTurn();
    }
    refresh();
    return;
  }
  if (state.turn !== 'player') return;
  if (!isLegal(state, 'player', card)) {
    sfx.illegal();
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    const led = state.played.warden.card;
    setPrompt(`You must follow <b>${suitById(led.suit).name}</b> — you still hold one.`);
    return;
  }
  busy = true;
  sfx.play();
  const resolution = playCard(state, 'player', card.id);
  refresh();
  if (resolution) {
    await resolveTrick(resolution);
  } else {
    busy = false;
    refresh();
    promptForTurn();
    wardenTurn();
  }
}

async function wardenTurn() {
  if (state.phase !== 'playing' || state.turn !== 'warden') return;
  busy = true;
  refresh();
  promptForTurn();
  await wait(780 + Math.random() * 420);
  const { card, surge } = chooseWardenCard(state);
  if (surge && useAbility(state, 'warden', 'surge')) {
    speak(wardenLine(state, 'surge'));
    sfx.surge();
    await wait(620);
  } else if (!state.played.player && Math.random() < 0.45) {
    speak(wardenLine(state, 'lead'));
  }
  sfx.play();
  const resolution = playCard(state, 'warden', card.id);
  refresh();
  if (resolution) {
    await resolveTrick(resolution);
  } else {
    busy = false;
    refresh();
    promptForTurn();
  }
}

async function resolveTrick(resolution) {
  busy = true;
  refresh();
  renderTrick(state, resolution);
  const won = resolution.winner === 'player';
  const winCard = resolution.played[resolution.winner].card;
  setVerdict(
    `${won ? '🏮 Your trick!' : '☾ Morrow takes it.'}` +
    `<span class="small">${cardLabel(winCard)} wins · ${resolution.damage} ♥ damage` +
    `${resolution.notes.length ? `<br>${resolution.notes.join(' · ')}` : ''}</span>`,
  );
  await wait(520);
  if (won) sfx.winTrick(); else sfx.loseTrick();
  if (resolution.lanternsInTrick > 0) {
    sfx.lantern();
    if (won) speak(wardenLine(state, 'lanternStolen'));
  } else if (Math.random() < 0.55) {
    speak(wardenLine(state, won ? 'loseTrick' : 'winTrick'));
  }
  floatNumber(resolution.loser, `-${resolution.damage} ♥`);
  hurtPanel(resolution.loser);
  if (resolution.lanternsInTrick > 0) {
    floatNumber(resolution.winner, `+${resolution.lanternsInTrick} ♥ 🏮`, 'heal');
  }
  renderHud(state);
  await wait(1350);

  if (resolution.matchOver) return endMatch();
  if (resolution.roundOver) {
    setVerdict('');
    return beginRound();
  }
  nextTrick(state, resolution);
  setVerdict('');
  busy = false;
  refresh();
  promptForTurn();
  if (state.hp.warden <= 6 && state.hp.warden > 0 && Math.random() < 0.5) speak(wardenLine(state, 'lowHp'));
  else if (state.hp.player <= 6 && state.hp.player > 0 && Math.random() < 0.5) speak(wardenLine(state, 'playerLow'));
  if (state.turn === 'warden') wardenTurn();
}

function endMatch() {
  const won = state.winner === 'player';
  saveRecord(won);
  showEndScreen(won);
}

function showEndScreen(won) {
  showScreen('end');
  $('end-screen').classList.toggle('lost', !won);
  $('end-kicker').textContent = won ? 'THE CROSSING IS YOURS' : 'THE WATER KEEPS ITS KEEPER';
  $('end-title').textContent = won ? 'THE LANTERNS ARE LIT' : 'THE WATER TAKES THE LIGHT';
  $('end-story').textContent = won
    ? 'Morrow bows into the mist as a hundred lanterns bloom along the black water. ' +
      'The far shore is yours, Lantern-Bearer — every light you stole still burning.'
    : 'One by one the lanterns gutter and go dark. Morrow rows you back to the near shore, ' +
      'smiling. “Again, little bearer. The water is patient.”';
  $('end-lanterns').textContent = '🏮 🏮 🏮 🏮 🏮';
  const s = state.stats;
  $('end-stats').innerHTML = [
    [s.tricksWon, 'tricks won'],
    [`🏮 ${state.lanterns.player}`, 'lanterns lit'],
    [state.round, state.round === 1 ? 'round' : 'rounds'],
    [`${s.biggestHit} ♥`, 'biggest hit'],
    [`${state.hp.player} ♥`, 'light remaining'],
  ].map(([value, label]) => `<div class="stat-box"><b>${value}</b><span>${label}</span></div>`).join('');
  if (won) sfx.winMatch(); else sfx.loseMatch();
  endFlourish(won);
  showRecord();
}

/* ---------------- abilities & buttons ---------------- */
function armAbility(ability) {
  if (busy || !state || state.phase !== 'playing') return;
  ensureAudio();
  if (ability === 'peek') {
    if (useAbility(state, 'player', 'peek')) {
      sfx.peek();
      setPrompt('👁 <b>Peek:</b> Morrow’s hand is revealed for this round.');
      refresh();
    }
  } else if (ability === 'surge') {
    if (useAbility(state, 'player', 'surge')) {
      sfx.surge();
      setPrompt('⚡ <b>Surge armed:</b> your next card counts +4.');
      refresh();
    }
  } else if (ability === 'swap') {
    if (canAfford(state, 'player', 'swap')) {
      swapArmed = !swapArmed;
      refresh();
      promptForTurn();
    }
  }
}

function toggleHelp(force) {
  const overlay = $('help-overlay');
  const show = force ?? overlay.classList.contains('hidden');
  overlay.classList.toggle('hidden', !show);
}

function bindUi() {
  $('btn-play').addEventListener('click', startMatch);
  $('btn-again').addEventListener('click', startMatch);
  $('btn-title').addEventListener('click', () => { showScreen('title'); showRecord(); });
  $('btn-how').addEventListener('click', () => toggleHelp(true));
  $('btn-help2').addEventListener('click', () => toggleHelp(true));
  $('btn-close-help').addEventListener('click', () => toggleHelp(false));
  $('help-overlay').addEventListener('click', (e) => { if (e.target.id === 'help-overlay') toggleHelp(false); });
  $('btn-peek').addEventListener('click', () => armAbility('peek'));
  $('btn-swap').addEventListener('click', () => armAbility('swap'));
  $('btn-surge').addEventListener('click', () => armAbility('surge'));
  $('btn-mute').addEventListener('click', () => {
    $('btn-mute').textContent = toggleMute() ? '✕' : '♪';
  });

  document.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (key === 'escape') { toggleHelp(false); swapArmed = false; if (state) refresh(); return; }
    if (key === 'm') { $('btn-mute').textContent = toggleMute() ? '✕' : '♪'; return; }
    if (key === 'h') { toggleHelp(); return; }
    if (!state || state.phase !== 'playing') {
      if (key === 'enter' || key === ' ') { e.preventDefault(); startMatch(); }
      return;
    }
    if (key === 'p') armAbility('peek');
    else if (key === 'x') armAbility('swap');
    else if (key === 's') armAbility('surge');
    else if (/^[1-7]$/.test(key)) {
      const card = state.hands.player[Number(key) - 1];
      if (card) {
        const el = document.querySelector(`#player-hand [data-card-id="${card.id}"]`);
        onPlayerCard(card, el ?? document.body);
      }
    }
  });
}

/* ---------------- boot / screenshot states ---------------- */
function boot() {
  renderTitleFan();
  renderHelpSuits();
  bindUi();
  showRecord();

  const shot = params.get('shot');
  if (shot === 'table') {
    state = tableShotState();
    showScreen('table');
    busy = false;
    refresh();
    setVerdict('🏮 Lantern at stake!<span class="small">Answer Morrow’s lead — or let the light go.</span>');
    speak('That lantern was MINE to extinguish!', 60000);
    promptForTurn();
  } else if (shot === 'win' || shot === 'loss') {
    state = endShotState(shot === 'win');
    showEndScreen(shot === 'win');
  } else {
    showScreen('title');
  }
}

boot();
export { ABILITY_COSTS, isMuted };
