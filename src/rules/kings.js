// Habilidades pasivas de los tres reyes (FR-026, research §14.3). Valores en params.js.

import { getParams } from './params.js';

export const KING_INFO = {
  treasurer: { id: 'treasurer', name: 'El Tesorero', desc: '+10 % de oro por turno.' },
  warrior: { id: 'warrior', name: 'El Guerrero', desc: 'Sus invasiones infligen un 10 % más de bajas.' },
  sage: { id: 'sage', name: 'El Sabio', desc: 'Los asesinos enemigos tienen un 20 % menos de probabilidad de matar a sus guardias.' },
};

export function goldMult(player) {
  return player.king === 'treasurer' ? getParams().kings.treasurer.goldMult : 1;
}

export function invasionCasualtyMult(attacker) {
  return attacker.king === 'warrior' ? getParams().kings.warrior.invasionCasualtyMult : 1;
}

export function killsGuardMult(defender) {
  return defender.king === 'sage' ? getParams().kings.sage.killsGuardMult : 1;
}
