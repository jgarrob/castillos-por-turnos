// Panel del mercado, reclutamiento y reconstrucción (acciones buy, train y repair).

import { h, toInt } from './dom.js';
import { fmt } from './format.js';
import { limits, BUY_ITEMS } from '../rules/actions.js';
import { getParams } from '../rules/params.js';
import { UNIT_ICON } from '../../assets/art.js';

const INFO = {
  food: { icon: UNIT_ICON.food, name: 'Comida', unit: 'lote de 100', note: 'Alimenta a tu población cada turno.' },
  bow: { icon: UNIT_ICON.archers, name: 'Arcos', unit: 'unidad', note: 'Cada arco convierte a un aldeano en arquero.' },
  catapult: { icon: UNIT_ICON.catapults, name: 'Catapulta', unit: 'unidad', note: 'Mucho daño al castillo. Cuántas puedes tener está limitado.' },
  guard: { icon: UNIT_ICON.guards, name: 'Guardia real', unit: 'unidad', note: 'Protege al rey de los asesinos.' },
  assassin: { icon: UNIT_ICON.assassins, name: 'Asesino', unit: 'unidad', note: 'Intenta matar al rey enemigo.' },
};

function arrow(now, prev) {
  if (prev == null || now === prev) return h('span', { class: 'trend flat' }, '＝');
  return now > prev ? h('span', { class: 'trend up', title: `antes ${fmt(prev)}` }, '▲') : h('span', { class: 'trend down', title: `antes ${fmt(prev)}` }, '▼');
}

export function marketPanel(state, onAction, locked) {
  const me = state.players[state.currentPlayer];
  const lim = limits(state);
  const prices = state.market.prices;
  const prev = state.market.previousPrices;
  const p = getParams();

  const rows = BUY_ITEMS.map((item) => {
    const max = lim.buy[item];
    const input = h('input', { type: 'number', min: 1, max: Math.max(1, max), value: Math.min(1, max) || 1, class: 'qty', 'aria-label': `Cantidad de ${INFO[item].name}` });
    const cost = h('span', { class: 'cost' });
    const btn = h('button', { class: 'btn', disabled: locked || max < 1, title: max < 1 ? 'No puedes comprar ahora' : '' }, 'Comprar');
    const upd = () => {
      const q = toInt(input.value, 1, Math.max(1, max));
      cost.textContent = `${fmt(q * prices[item])} 🪙`;
    };
    input.addEventListener('input', upd);
    upd();
    btn.addEventListener('click', () => onAction({ type: 'buy', item, qty: toInt(input.value, 1, Math.max(1, max)) }));
    const maxBtn = h('button', { class: 'btn mini', disabled: locked || max < 1, onclick: () => { input.value = max; upd(); } }, 'Máx');
    return h('div', { class: 'market-row' },
      h('div', { class: 'item' }, h('span', { class: 'item-icon' }, INFO[item].icon),
        h('div', {}, h('strong', {}, INFO[item].name), h('small', {}, INFO[item].note))),
      h('div', { class: 'price' }, `${fmt(prices[item])} 🪙`, arrow(prices[item], prev && prev[item]), h('small', {}, INFO[item].unit)),
      h('div', { class: 'buy' }, input, maxBtn, cost, btn),
      h('div', { class: 'max-note' }, `máx. ${fmt(max)}`));
  });

  // Reclutar soldados
  const trainIn = h('input', { type: 'number', min: 1, max: Math.max(1, lim.train), value: Math.min(100, lim.train) || 1, class: 'qty' });
  const trainCost = h('span', { class: 'cost' });
  const updT = () => (trainCost.textContent = `${fmt(toInt(trainIn.value, 1, Math.max(1, lim.train)) * p.economy.trainCost)} 🪙`);
  trainIn.addEventListener('input', updT);
  updT();

  // Reconstruir castillo
  const missing = me.castleMaxHp - me.castleHp;
  const repIn = h('input', { type: 'number', min: 1, max: Math.max(1, lim.repairGold), value: Math.min(lim.repairGold, 1000) || 1, class: 'qty' });
  const repHp = h('span', { class: 'cost' });
  const updR = () => {
    const g = toInt(repIn.value, 1, Math.max(1, lim.repairGold));
    repHp.textContent = `+${fmt(Math.min(missing, Math.floor(g / lim.repairUnitCost)))} ❤️`;
  };
  repIn.addEventListener('input', updR);
  updR();

  return h('div', { class: 'action-tab' },
    h('p', { class: 'hint' }, `Una compra es de un solo tipo de artículo y en la cantidad que puedas pagar. Tienes ${fmt(me.gold)} 🪙.`),
    ...rows,
    h('div', { class: 'market-row' },
      h('div', { class: 'item' }, h('span', { class: 'item-icon' }, '🛡️'),
        h('div', {}, h('strong', {}, 'Reclutar soldados'), h('small', {}, 'Convierte aldeanos en soldados. Menos aldeanos, menos oro por turno.'))),
      h('div', { class: 'price' }, `${p.economy.trainCost} 🪙`, h('small', {}, 'por soldado')),
      h('div', { class: 'buy' }, trainIn, h('button', { class: 'btn mini', disabled: locked || lim.train < 1, onclick: () => { trainIn.value = lim.train; updT(); } }, 'Máx'), trainCost,
        h('button', { class: 'btn', disabled: locked || lim.train < 1, onclick: () => onAction({ type: 'train', qty: toInt(trainIn.value, 1, Math.max(1, lim.train)) }) }, 'Reclutar')),
      h('div', { class: 'max-note' }, `máx. ${fmt(lim.train)}`)),
    h('div', { class: 'market-row' },
      h('div', { class: 'item' }, h('span', { class: 'item-icon' }, '🔧'),
        h('div', {}, h('strong', {}, 'Reconstruir castillo'), h('small', {}, missing > 0 ? `Faltan ${fmt(missing)} ❤️. Cuesta ${fmt(lim.repairUnitCost)} 🪙 por punto${state.phase === 'final' ? ' (fase final: doble)' : ''}.` : 'Tu castillo está intacto.'))),
      h('div', { class: 'price' }, `${fmt(lim.repairUnitCost)} 🪙`, h('small', {}, 'por punto')),
      h('div', { class: 'buy' }, repIn, h('button', { class: 'btn mini', disabled: locked || lim.repairGold < 1, onclick: () => { repIn.value = lim.repairGold; updR(); } }, 'Máx'), repHp,
        h('button', { class: 'btn', disabled: locked || lim.repairGold < 1, onclick: () => onAction({ type: 'repair', gold: toInt(repIn.value, 1, Math.max(1, lim.repairGold)) }) }, 'Reconstruir')),
      h('div', { class: 'max-note' }, missing > 0 ? `máx. ${fmt(lim.repairGold)} 🪙` : '')));
}
