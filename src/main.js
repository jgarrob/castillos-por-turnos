// Controlador del juego: conecta las pantallas con el motor de reglas.
// La interfaz solo cambia el estado a través de applyAction / startTurn / endTurn (FR-016).

import { clear, h } from './ui/dom.js';
import { createGame } from './rules/state.js';
import { applyAction, endTurn, validateAction } from './rules/actions.js';
import { startTurn } from './rules/turn.js';
import { chooseAction } from './ai/ai.js';
import { loadProfile, saveProfile, updateProfile, appendHistory, summarizeGame } from './ai/profile.js';
import { loadAchievements, saveAchievements, evaluateAchievements, loadProgress, saveProgress, updateProgress } from './rules/achievements.js';
import { load, save, clearAll, KEYS } from './storage.js';
import { getParams } from './rules/params.js';
import { play, setSoundEnabled } from './ui/audio.js';
import { setSpeed, getSpeed, skip, resetSkip, wait, playEffects } from './ui/animations.js';
import { menuScreen, modeScreen, gameScreen, endScreen, settingsScreen, transitionScreen } from './ui/screens.js';
import { kingSelectView } from './ui/king-select.js';
import { replayView } from './ui/replay-view.js';
import { tutorialView, TUTORIAL_START } from './ui/tutorial.js';
import { duelsView } from './ui/attack-panel.js';
import { DEFAULT_TAB } from './ui/tabs.js';
import { KING_INFO } from './rules/kings.js';
import { fmt } from './ui/format.js';

const root = document.getElementById('app');
const settings = { sound: true, animationSpeed: 'normal', aiLevel: 'adaptive', ...load(KEYS.settings, {}) };
setSoundEnabled(settings.sound !== false);
setSpeed(settings.animationSpeed || 'normal');

let game = null; // { state, log, tab, locked, reject, banner, practice, profile }
let setup = null;

function show(node) {
  clear(root).append(node);
}

function saveSettings(patch) {
  Object.assign(settings, patch);
  save(KEYS.settings, settings);
  setSoundEnabled(settings.sound !== false);
  setSpeed(settings.animationSpeed || 'normal');
}

/* ---------------- Navegación ---------------- */

function goMenu() {
  game = null;
  show(menuScreen({
    profile: loadProfile(),
    onPlay: (mode) => goMode(mode),
    onTutorial: () => goTutorial(0),
    onSettings: goSettings,
  }));
}

function goMode(mode) {
  show(modeScreen({
    mode, settings,
    onBack: goMenu,
    onStart: (opts) => {
      setup = opts;
      saveSettings({ aiLevel: opts.aiLevel || settings.aiLevel });
      show(kingSelectView({
        names: opts.names,
        isAI: opts.mode === 'hva',
        onBack: () => goMode(mode),
        onDone: (kings) => {
          // La IA elige un rey: contra su perfil si es adaptativa, al azar si no
          if (opts.mode === 'hva') kings[1] = pickAIKing(kings[0], opts.aiLevel);
          startGame({ ...opts, kings });
        },
      }));
    },
  }));
}

function pickAIKing(humanKing, level) {
  const order = ['treasurer', 'sage', 'archer', 'besieger'];
  if (level === 'adaptive') {
    const t = loadProfile();
    const w = t.winRoutes || {};
    const total = (w.invasion || 0) + (w.catapults || 0) + (w.assassin || 0);
    if (total > 0 && (w.assassin || 0) / total > 0.3) return 'sage';
    if (total > 0 && (w.catapults || 0) / total > 0.4) return 'besieger';
  }
  return order[Math.floor(Math.random() * order.length)];
}

function goTutorial(step) {
  show(tutorialView({
    step,
    onNext: () => goTutorial(step + 1),
    onPrev: () => goTutorial(step - 1),
    onExit: goMenu,
    onPractice: () => startGame({
      mode: 'hva', aiLevel: 'easy', names: ['Aprendiz', 'Rey Rival (IA)'], kings: ['treasurer', 'archer'],
      fixedStart: TUTORIAL_START, maxTurnsPerPlayer: 10, practice: true,
    }),
  }));
}

function goSettings() {
  show(settingsScreen({
    settings, unlocked: loadAchievements(), progress: loadProgress(loadProfile().games),
    onChange: (p) => { saveSettings(p); goSettings(); },
    onClear: () => {
      if (confirm('¿Borrar el perfil de la IA, el historial, los logros y los ajustes guardados?')) { clearAll(); location.reload(); }
    },
    onBack: goMenu,
  }));
}

/* ---------------- Partida ---------------- */

function startGame(opts) {
  const state = createGame(opts);
  game = {
    state, tab: DEFAULT_TAB, locked: false, reject: '', banner: '',
    practice: !!opts.practice, opts,
    log: [{ text: `Empieza la partida (semilla ${state.seed}). Empieza ${state.players[state.currentPlayer].name}.`, cls: 'sys' }],
    profile: opts.mode === 'hva' && !opts.practice ? loadProfile() : null,
  };
  beginTurn();
}

function pushLog(events, startOf = null) {
  for (const e of events) {
    const cls = { phaseChange: 'phase', randomEvent: 'event', victory: 'win', starvation: 'warn', duel: 'duel', gold: 'gold', food: 'food' }[e.kind] || '';
    game.game_dummy = 0;
    game.log.push({ text: e.text, cls });
  }
  const duels = duelsView(events);
  if (duels) game.log.push({ text: '', view: duels, cls: 'duel' });
}

function render() {
  if (!game) return;
  const { state } = game;
  if (state.phase === 'ended') return renderEnd();
  const node = gameScreen({
    state, tab: game.tab, locked: game.locked, reject: game.reject, banner: game.banner,
    log: game.log, speed: getSpeed(),
    onAction: onHumanAction,
    onTab: (t) => { game.tab = t; game.reject = ''; render(); },
    onMenu: () => { if (confirm('¿Volver al menú? Se perderá la partida en curso.')) goMenu(); },
    onSkip: skip,
    onSpeed: (v) => { saveSettings({ animationSpeed: v }); render(); },
  });
  show(node);
  const li = document.getElementById('log-list');
  if (li) li.lastElementChild?.scrollIntoView({ block: 'nearest' });
}

function beginTurn() {
  const { state } = game;
  if (state.phase === 'ended') return renderEnd();
  const { events } = startTurn(state);
  if (events.some((e) => ['phaseChange', 'randomEvent', 'starvation'].includes(e.kind))) play('alert');
  pushLog(events);
  const me = state.players[state.currentPlayer];
  game.banner = '';
  const special = events.find((e) => e.kind === 'phaseChange') || events.find((e) => e.kind === 'randomEvent') || events.find((e) => e.kind === 'starvation');
  if (special) game.banner = special.text;
  game.reject = '';
  game.tab = DEFAULT_TAB; // por defecto «Atacar»; para comprar hay que pulsar la pestaña del mercado
  game.locked = false;

  // En dos jugadores se muestra una pantalla intermedia (aunque se vea todo, evita acciones por error)
  if (state.mode === 'hvh' && state.turn > 1 && !game.transitionDone) {
    game.transitionDone = true;
    show(transitionScreen({ player: me, state, onReady: () => { render(); } }));
    return;
  }
  game.transitionDone = false;
  render();
  if (me.isAI) setTimeout(runAI, 50);
}

async function runAI() {
  if (!game) return;
  const { state } = game;
  const me = state.players[state.currentPlayer];
  if (!me.isAI || state.phase === 'ended') return;
  game.locked = true;
  await wait(getParams().ai.turnPauseMs);
  if (!game) return;
  const action = chooseAction(state, game.profile);
  await perform(action, true);
}

async function onHumanAction(action) {
  if (!game || game.locked) return;
  const v = validateAction(game.state, action);
  if (!v.ok) {
    game.reject = `⛔ ${v.reason}`;
    play('hurt');
    render();
    return;
  }
  game.locked = true;
  game.reject = '';
  await perform(action, false);
}

async function perform(action, isAI) {
  const { state } = game;
  const idx = state.currentPlayer;
  const actor = state.players[idx];
  resetSkip();
  const res = applyAction(state, action);
  if (!res.ok) {
    game.locked = false;
    game.reject = `⛔ ${res.reason}`;
    render();
    return;
  }
  pushLog(res.events);
  // Primero se pinta el estado ya resuelto y luego se anima encima
  const prevLocked = game.locked;
  game.locked = true;
  render();
  try {
    await playEffects(root, state, action, res, idx);
  } catch (e) {
    console.warn('animación', e);
  }
  game.locked = prevLocked;
  if (state.phase === 'ended') return renderEnd();
  endTurn(state);
  if (state.phase === 'ended') return renderEnd();
  beginTurn();
}

function renderEnd() {
  const { state } = game;
  if (game.finalized !== state.seed + ':' + state.log.length) {
    game.finalized = state.seed + ':' + state.log.length;
    game.newAchievements = finalizeGame();
    const w = state.result.winner;
    play(w === 0 || (w != null && !state.players[w].isAI) ? 'win' : w == null ? 'click' : 'lose');
  }
  show(endScreen({
    state, newAchievements: game.newAchievements,
    onMenu: goMenu,
    onAgain: () => startGame({ ...game.opts, seed: null }),
    onReplay: () => show(replayView({ state, onClose: renderEnd })),
  }));
}

/** Guarda perfil, historial y logros al terminar. Devuelve los logros nuevos. */
function finalizeGame() {
  const { state } = game;
  const result = { ...state.result, seed: state.seed };
  let earned = [];
  if (!game.practice) {
    appendHistory({ ...summarizeGame(result, 0), mode: state.mode, level: state.aiLevel, kings: state.players.map((p) => p.king), seed: state.seed });
    if (state.mode === 'hva') {
      const prevProfile = loadProfile();
      const prof = updateProfile(prevProfile, result, 0);
      saveProfile(prof);
      const progress = updateProgress(loadProgress(prevProfile.games), result, 0, state.players[0].king);
      saveProgress(progress);
      const have = loadAchievements();
      earned = evaluateAchievements(result, progress, 0, have);
      // «Coleccionista» puede completarse con otro logro de la misma partida: se vuelve a evaluar
      const second = evaluateAchievements(result, progress, 0, [...have, ...earned]);
      earned = [...earned, ...second];
      if (earned.length) saveAchievements([...have, ...earned]);
    }
  }
  return earned;
}

// Información útil para depurar desde la consola del navegador.
window.__juego = { get game() { return game; }, getParams, KING_INFO, fmt };

goMenu();
