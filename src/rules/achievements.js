// Logros locales (FR-027, research §14.4). Se evalúan al terminar la partida.

import { getParams } from './params.js';
import { load, save, KEYS } from '../storage.js';

export const ACHIEVEMENTS = {
  noLosses: { name: 'Sin bajas', desc: 'Gana sin perder ni un soldado.' },
  regicide: { name: 'Regicida', desc: 'Gana asesinando al rey enemigo.' },
  siege: { name: 'Asedio', desc: 'Gana destruyendo el castillo enemigo.' },
  treasure: { name: 'Tesoro', desc: 'Acumula 20.000 de oro.' },
  endurance: { name: 'Resistencia', desc: 'Gana por puntos en la fase final.' },
  veteran: { name: 'Veterano', desc: 'Juega 10 partidas.' },
};

/**
 * Devuelve los logros NUEVOS de `playerIdx` en esta partida.
 * `unlocked` es la lista [{id,...}] ya guardada; `gamesPlayed` el total de partidas (incluida esta).
 */
export function evaluateAchievements(result, unlocked = [], playerIdx = 0, gamesPlayed = 1) {
  const a = getParams().achievements;
  const have = new Set((unlocked || []).map((x) => x.id));
  const st = result.stats[playerIdx];
  const won = result.winner === playerIdx;
  const earned = [];
  const grant = (id) => {
    if (!have.has(id)) earned.push({ id, unlockedAt: Date.now(), gameSeed: result.seed ?? null });
  };
  if (won && st.casualtiesSuffered.soldiers <= a.noLossesSoldiers) grant('noLosses');
  if (won && result.reason === 'kingKilled') grant('regicide');
  if (won && result.reason === 'castleDestroyed') grant('siege');
  if (st.maxGold >= a.treasureGold) grant('treasure');
  if (won && result.reason === 'points' && st.turnsInFinalPhase > 0) grant('endurance');
  if (gamesPlayed >= a.veteranGames) grant('veteran');
  return earned;
}

export function loadAchievements() {
  return load(KEYS.achievements, []);
}

export function saveAchievements(list) {
  return save(KEYS.achievements, list);
}
