// Resolución de combates (research §7). Todo el azar sale del generador del estado.
// Cada función devuelve un resultado detallado; actions.js lo aplica al estado.

import { getParams } from './params.js';
import { float, next } from './rng.js';
import { invasionCasualtyMult, killsGuardMult } from './kings.js';

function inFinal(state) {
  return state.phase === 'final';
}

function invasionParams(state) {
  const p = getParams();
  const fin = inFinal(state);
  return {
    advantage: fin ? p.finalPhase.defenderAdvantage : p.combat.defenderAdvantage,
    threshold: fin ? p.finalPhase.invasionThreshold : p.combat.invasionThreshold,
    factor: p.combat.casualtyFactor,
    roll: p.combat.attackRoll,
  };
}

/** Invasión: A soldados del atacante contra los soldados del defensor. */
export function resolveInvasion(state, attIdx, A) {
  const att = state.players[attIdx];
  const def = state.players[1 - attIdx];
  const q = invasionParams(state);
  const D = def.soldiers;
  const forceAtk = A * float(state, ...q.roll);
  const forceDef = D * q.advantage * float(state, ...q.roll);
  const lossA = Math.min(A, Math.round(forceDef * q.factor));
  const lossD = Math.min(D, Math.round(forceAtk * q.factor * invasionCasualtyMult(att)));
  const survivors = A - lossA;
  const remaining = D - lossD;
  const success = survivors > remaining && remaining <= q.threshold;
  return { sent: A, defenders: D, lossA, lossD, survivors, remaining, threshold: q.threshold, success };
}

/** Arqueros: bajas repartidas 60/25/15 entre aldeanos, soldados y arqueros del rival. */
export function resolveArchers(state, attIdx, N) {
  const def = state.players[1 - attIdx];
  const c = getParams().combat.archers;
  const total = Math.round(N * c.perArcher * float(state, ...c.roll));
  const losses = { villagers: 0, soldiers: 0, archers: 0 };
  let pending = total;
  for (const unit of ['villagers', 'soldiers', 'archers']) {
    const want = Math.round(total * c.split[unit]);
    const n = Math.min(def[unit], want, pending);
    losses[unit] = n;
    pending -= n;
  }
  // Reparto del sobrante (por redondeo o por falta de unidades) hacia los que aún tienen
  for (const unit of ['villagers', 'soldiers', 'archers']) {
    if (pending <= 0) break;
    const n = Math.min(def[unit] - losses[unit], pending);
    losses[unit] += n;
    pending -= n;
  }
  return { sent: N, requested: total, losses };
}

/** Catapultas: daño al castillo y bajas proporcionales entre aldeanos, soldados y arqueros. */
export function resolveCatapults(state, attIdx, C) {
  const def = state.players[1 - attIdx];
  const p = getParams();
  const c = p.combat.catapults;
  const mult = inFinal(state) ? p.finalPhase.catapultDamageMult : 1;
  const damage = Math.min(def.castleHp, Math.round(C * c.damage * float(state, ...c.roll) * mult));
  const wanted = C * c.populationPer;
  const pool = def.villagers + def.soldiers + def.archers;
  const losses = { villagers: 0, soldiers: 0, archers: 0 };
  if (pool > 0) {
    const total = Math.min(wanted, pool);
    let given = 0;
    for (const unit of ['villagers', 'soldiers', 'archers']) {
      const n = Math.min(def[unit], Math.floor((total * def[unit]) / pool));
      losses[unit] = n;
      given += n;
    }
    for (const unit of ['villagers', 'soldiers', 'archers']) {
      if (given >= total) break;
      const n = Math.min(def[unit] - losses[unit], total - given);
      losses[unit] += n;
      given += n;
    }
  }
  return { sent: C, damage, losses };
}

/** Probabilidades de cada duelo de la infiltración para este defensor. */
export function duelOdds(state, defIdx) {
  const i = getParams().infiltration;
  const def = state.players[defIdx];
  const die = i.assassinDies;
  const kill = Math.min(1 - die, i.killsGuard * killsGuardMult(def));
  return { die, kill, evade: Math.max(0, 1 - die - kill) };
}

/** Infiltración: el asesino se enfrenta uno a uno a cada guardia (evade / mata / muere). */
export function resolveInfiltration(state, attIdx) {
  const defIdx = 1 - attIdx;
  const def = state.players[defIdx];
  const odds = duelOdds(state, defIdx);
  const total = def.guards;
  const duels = [];
  let killed = 0;
  let assassinDied = false;
  for (let g = 0; g < total; g++) {
    const r = next(state);
    let result;
    if (r < odds.die) {
      result = 'died';
      assassinDied = true;
    } else if (r < odds.die + odds.kill) {
      result = 'killed';
      killed++;
    } else {
      result = 'evaded';
    }
    duels.push({ index: g + 1, of: total, result });
    if (assassinDied) break;
  }
  return { guards: total, duels, killed, assassinDied, success: !assassinDied };
}

/* ---------- Vistas previas para la interfaz (FR-029): no consumen azar ---------- */

export function previewInvasion(state, attIdx, A) {
  const def = state.players[1 - attIdx];
  const q = invasionParams(state);
  const D = def.soldiers;
  const att = state.players[attIdx];
  const km = invasionCasualtyMult(att);
  const lossAMin = Math.min(A, Math.round(D * q.advantage * q.roll[0] * q.factor));
  const lossAMax = Math.min(A, Math.round(D * q.advantage * q.roll[1] * q.factor));
  const lossDMin = Math.min(D, Math.round(A * q.roll[0] * q.factor * km));
  const lossDMax = Math.min(D, Math.round(A * q.roll[1] * q.factor * km));
  // Probabilidad aproximada de éxito: se estima recorriendo el rango de tiradas
  let wins = 0;
  const n = 11;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const ra = q.roll[0] + ((q.roll[1] - q.roll[0]) * i) / (n - 1);
      const rd = q.roll[0] + ((q.roll[1] - q.roll[0]) * j) / (n - 1);
      const la = Math.min(A, Math.round(D * q.advantage * rd * q.factor));
      const ld = Math.min(D, Math.round(A * ra * q.factor * km));
      if (A - la > D - ld && D - ld <= q.threshold) wins++;
    }
  }
  return { lossA: [lossAMin, lossAMax], lossD: [lossDMin, lossDMax], successChance: wins / (n * n), threshold: q.threshold };
}

export function previewArchers(state, attIdx, N) {
  const c = getParams().combat.archers;
  return { casualties: [Math.round(N * c.perArcher * c.roll[0]), Math.round(N * c.perArcher * c.roll[1])] };
}

export function previewCatapults(state, attIdx, C) {
  const p = getParams();
  const c = p.combat.catapults;
  const mult = inFinal(state) ? p.finalPhase.catapultDamageMult : 1;
  const def = state.players[1 - attIdx];
  return {
    damage: [Math.min(def.castleHp, Math.round(C * c.damage * c.roll[0] * mult)), Math.min(def.castleHp, Math.round(C * c.damage * c.roll[1] * mult))],
    casualties: C * c.populationPer,
  };
}

export function previewInfiltration(state, attIdx) {
  const defIdx = 1 - attIdx;
  const odds = duelOdds(state, defIdx);
  const guards = state.players[defIdx].guards;
  return { guards, odds, successChance: Math.pow(1 - odds.die, guards) };
}
