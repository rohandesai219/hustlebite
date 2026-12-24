import { ingredients, jain, sideItems, PACKAGED_BLENDS } from './catalog.js';

export const DEFAULT_PROFILE = { jain: false, noOnionGarlic: false, noGreens: false, avoid: [], maxMinutes: 30, allowSoaking: false, lighter: false };

/** Why an ingredient is not allowed in this home, or null when it is. */
export function blockReason(id, profile) {
  const item = ingredients[id];
  if (!item) return 'unknown ingredient';
  if (profile.jain && jain.neverUse.includes(id)) return 'Jain rules';
  if (profile.jain && profile.noGreens && jain.leafyGreens.includes(id)) return 'leafy greens are off';
  if (profile.noOnionGarlic && item.groups.includes('onionGarlic')) return 'no onion or garlic';
  if (profile.avoid.includes(id)) return 'on your avoid list';
  return null;
}

/**
 * The only place that decides whether a dish may be served. Plan, swap, lock,
 * search, shopping and the cook message all call it.
 */
export function check(recipe, profile, { ignoreTime = false } = {}) {
  const fail = (reason) => ({ ok: false, reason });
  if (!ignoreTime) {
    if (recipe.minutes > profile.maxMinutes) return fail(`takes ${recipe.minutes} minutes`);
    if (recipe.ahead && !profile.allowSoaking) return fail('needs soaking');
  }
  const items = [];
  const leftOut = [];
  for (const item of recipe.items) {
    const why = blockReason(item.id, profile);
    if (!why) items.push({ id: item.id, g: item.g });
    else if (item.optional) leftOut.push(item.id);
    else return fail(`${ingredients[item.id]?.en ?? item.id}: ${why}`);
  }
  const hasPulse = items.some((i) => jain.pulses.includes(i.id));
  if (profile.jain && hasPulse && items.some((i) => i.id === 'curd')) return fail('curd with a pulse');
  const sides = [];
  for (const full of recipe.sides) {
    // The weight loss goal halves roti and rice, never the dish itself.
    const side = profile.lighter && ['roti', 'rice'].includes(full.id) ? { ...full, qty: full.qty / 2 } : full;
    const parts = sideItems(side, profile.jain || recipe.jain);
    const curdClash = profile.jain && hasPulse && side.id === 'curd';
    if (!curdClash && parts.every((p) => !blockReason(p.id, profile))) sides.push({ id: side.id, qty: side.qty });
    else if (!side.optional && side.id !== 'salad') return fail(`${side.id} on the side`);
  }
  const restricted = profile.jain || profile.noOnionGarlic;
  const labelCheck = restricted ? recipe.spices.map((s) => s.id).filter((id) => PACKAGED_BLENDS.includes(id)) : [];
  return { ok: true, items, sides, leftOut, labelCheck, saladJain: profile.jain || recipe.jain };
}

/** True for homes that saved Jain, no-onion-garlic or avoid settings before those left the Home screen. */
export const hasRules = (p) => !!(p.jain || p.noOnionGarlic || p.noGreens || p.avoid.length);

/** Every ingredient on the plate, sides included, in grams per person. */
export const plate = (serving) => [...serving.items, ...serving.sides.flatMap((s) => sideItems(s, serving.saladJain))];

export function nutrition(serving) {
  const total = { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 };
  for (const { id, g } of plate(serving)) for (const k in total) total[k] += (ingredients[id].per100[k] * g) / 100;
  return total;
}

/** The complete never-use list for a home, as ingredient ids. */
export function neverUse(profile) {
  const ids = new Set(profile.avoid);
  if (profile.jain) jain.neverUse.forEach((id) => ids.add(id));
  if (profile.jain && profile.noGreens) jain.leafyGreens.forEach((id) => ids.add(id));
  if (profile.noOnionGarlic) for (const id in ingredients) if (ingredients[id].groups.includes('onionGarlic')) ids.add(id);
  return [...ids];
}
