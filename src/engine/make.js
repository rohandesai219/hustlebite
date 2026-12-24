import { ingredients, jain as jainRules } from './catalog.js';
import { blockReason } from './rules.js';

/** Fixed cooking rules, no AI. Oil is grams per person. */
export const METHODS = {
  airfry: { name: 'Air fryer', note: 'Crisp, with very little oil', hi: 'एयर फ्रायर', oil: 3, minutes: 20, search: 'air fryer' },
  shallow: { name: 'Tawa', note: 'Golden, with a little oil', hi: 'तवा', oil: 9, minutes: 20, search: 'tawa' },
  deep: { name: 'Deep fry', note: 'Pakora, for a treat', hi: 'पकोड़ा', oil: 18, minutes: 25, search: 'pakora' },
  stir: { name: 'Quick sabzi', note: 'Tossed in a kadhai', hi: 'सब्ज़ी', oil: 6, minutes: 15, search: 'dry sabzi' },
  pot: { name: 'One pot', note: 'Pressure cooker', hi: 'कुकर', oil: 6, minutes: 25, search: 'one pot cooker' },
  steam: { name: 'Steam', note: 'Soft and light', hi: 'भाप में', oil: 2, minutes: 25, search: 'steamed' },
  raw: { name: 'No cooking', note: 'Salad or bowl', hi: 'सलाद', oil: 2, minutes: 10, search: 'salad' },
};

export const CHOICES = [
  ['Protein', ['paneer', 'soya', 'tofu', 'sprouts', 'moongdal', 'chole', 'rajma', 'kalachana', 'lobia', 'chanadal', 'toor', 'masoor', 'curd', 'cheese']],
  ['Vegetables', ['potato', 'onion', 'tomato', 'capsicum', 'spinach', 'methi', 'cauliflower', 'cabbage', 'carrot', 'peas', 'corn', 'beans', 'bhindi', 'brinjal', 'lauki', 'mushroom', 'broccoli', 'beetroot', 'sweetpotato', 'pumpkin', 'rawbanana', 'cucumber', 'springonion']],
  ['Grains and flours', ['besan', 'rice', 'oats', 'poha', 'rava', 'atta', 'ragi', 'bajra', 'jowar', 'dalia', 'millet', 'quinoa']],
  ['Extras', ['garlic', 'lemon', 'peanut', 'cashew', 'seeds', 'coconut']],
];

const KIND = {};
const kind = (name, ids) => ids.split(' ').forEach((id) => { KIND[id] = name; });
kind('flour', 'besan atta rava oats ragi bajra jowar'); kind('protein', 'paneer tofu soya cheese');
kind('pulse', 'moongdal toor rajma chole kalachana lobia chanadal masoor'); kind('grain', 'rice dalia quinoa millet poha');
kind('hard', 'potato rawbanana carrot beetroot sweetpotato cauliflower beans pumpkin broccoli brinjal lauki');
kind('soft', 'onion capsicum tomato spinach methi cabbage corn peas mushroom bhindi springonion sprouts cucumber');
kind('dairy', 'curd'); kind('extra', 'peanut cashew seeds coconut lemon garlic');

const PORTION = { paneer: 75, tofu: 100, soya: 35, cheese: 25, curd: 60, garlic: 4, lemon: 12, coconut: 12, peanut: 12, cashew: 10, seeds: 8 };
const COOK_ONLY = ['potato', 'rawbanana', 'brinjal', 'bhindi', 'lauki', 'mushroom', 'cauliflower', 'beans', 'pumpkin', 'sweetpotato', 'broccoli', 'methi', 'soya'];
const MASH = ['potato', 'sweetpotato', 'rawbanana'];
const WHOLE_BEANS = ['rajma', 'chole', 'kalachana', 'lobia'];
const nm = (id) => ingredients[id].en.replace(/\s*\(.*\)/, '').toLowerCase();
const list = (ids) => { const w = ids.map(nm); return w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w.at(-1)}`; };
const cap = (s) => s[0].toUpperCase() + s.slice(1);

function suits(id, method) {
  const k = KIND[id];
  if (!k) return false;
  if (id === 'cucumber') return method === 'raw';
  if (method === 'raw') return !['flour', 'grain', 'pulse'].includes(k) && !COOK_ONLY.includes(id);
  if (['airfry', 'shallow', 'deep'].includes(method)) return k !== 'grain' || id === 'rice' || id === 'poha';
  if (id === 'cheese') return false;
  if (method === 'steam') return k === 'flour' ? id !== 'ragi' : k !== 'grain' && k !== 'pulse';
  return k !== 'flour' && k !== 'dairy';
}

/**
 * Turns chosen ingredients and a method into a full recipe record, or says why it can't.
 * The result still goes through rules.check like every other dish.
 */
export function makeRecipe(picks, method, profile) {
  const m = METHODS[method];
  const allowed = (id) => !blockReason(id, profile);
  let use = [...new Set(picks)].filter((id) => allowed(id) && suits(id, method));
  const addedByUs = [];
  const of = (...kinds) => use.filter((id) => kinds.includes(KIND[id]));
  if (!of('protein', 'pulse', 'grain', 'hard', 'soft').length) return { error: `Pick at least one vegetable, protein or grain that works with ${m.name.toLowerCase()}.` };

  const fried = ['airfry', 'shallow', 'deep'].includes(method);
  const mash = fried ? use.filter((id) => MASH.includes(id) || KIND[id] === 'grain' || KIND[id] === 'pulse') : [];
  const shape = method === 'deep' ? 'pakora' : fried && mash.length ? 'tikki' : fried && of('flour').length ? (method === 'shallow' ? 'chilla' : 'tikki') : method === 'steam' && of('flour').length ? 'muthia' : fried ? 'bites' : method;
  if (['pakora', 'tikki'].includes(shape) && !of('flour').length) {
    const binder = ['besan', 'rava', 'oats'].find(allowed);
    if (!binder) return { error: 'This needs a flour to hold it together, and your food rules leave none. Try a quick sabzi.' };
    use.push(binder); addedByUs.push(binder);
  }
  const pulsey = use.some((id) => jainRules.pulses.includes(id));
  if (profile.jain && pulsey) use = use.filter((id) => id !== 'curd');
  const leftOut = [...new Set(picks)].filter((id) => !use.includes(id));

  const veg = of('hard', 'soft'); const filling = of('protein', 'pulse', 'grain', 'flour').length > 0;
  const grams = new Map();
  const share = (g, k) => Math.max(5, Math.round(g / of(k).length / 5) * 5);
  for (const id of use) {
    const k = KIND[id];
    grams.set(id, PORTION[id] ?? (k === 'flour' ? share(['chilla', 'muthia'].includes(shape) && !addedByUs.includes(id) ? 50 : 25, k)
      : k === 'pulse' ? share(method === 'pot' ? 50 : 40, k) : k === 'grain' ? share(fried ? 30 : 55, k)
        : Math.max(20, Math.round(Math.min(120, (filling ? 170 : 240) / veg.length) / 5) * 5)));
  }
  for (const [id, g] of method === 'raw' ? [['lemon', 12], ['coriander', 4]] : [['ginger', 3], ['chilli', 2], ['coriander', 4]]) if (allowed(id) && !grams.has(id)) grams.set(id, g);
  grams.set('oil', m.oil);
  const has = (id) => grams.has(id);
  const season = [has('ginger') && 'ginger', has('chilli') && 'chilli', has('garlic') && 'garlic'].filter(Boolean).join(', ');
  const withSeason = season ? `${season}, ` : '';
  const curd = use.includes('curd') ? 'curd, ' : '';
  const top = has('coriander') ? ' Top with coriander.' : '';

  const steps = [];
  const pulses = of('pulse'); const beans = pulses.filter((id) => WHOLE_BEANS.includes(id));
  if (pulses.length && method !== 'pot') steps.push(`Use ${list(pulses)} that is already boiled soft. Boil it fully, because undercooked beans can make you ill.`);
  if (use.includes('soya')) steps.push('Boil the soya chunks for 5 minutes, then squeeze them dry and halve them.');
  if (use.includes('sprouts')) steps.push('Steam the sprouts for 5 to 7 minutes until hot all through. Do not serve them raw.');
  const boil = method === 'raw' ? use.filter((id) => id === 'corn' || id === 'peas') : [];
  if (boil.length) steps.push(`Boil the ${list(boil)} for 5 minutes and cool.`);
  const roots = mash.filter((id) => MASH.includes(id));
  if (shape === 'tikki' && roots.length) steps.push(`Boil the ${list(roots)} until soft, then peel.`);
  if (use.includes('rice') && method !== 'pot') steps.push('Use freshly cooked rice.');
  if (use.includes('poha') && method !== 'pot') steps.push('Rinse the poha and drain it well.');
  const grains = of('grain').filter((id) => !['rice', 'poha'].includes(id));
  if (method === 'stir' && grains.length) steps.push(`Cook the ${list(grains)} as the pack says, and drain.`);

  const all = [...veg.filter((id) => !mash.includes(id)), ...of('protein')];
  const whole = all.filter((id) => ['corn', 'peas', 'sprouts'].includes(id));
  const chop = all.filter((id) => !whole.includes(id));
  const prep = (verb, after = '') => [chop.length && `${verb} the ${list(chop)}${after}.`, whole.length && (verb.startsWith('Finely') || verb.startsWith('Grate') || verb.startsWith('Slice') ? `Lightly crush the ${list(whole)}.` : `Keep the ${list(whole)} whole.`)].filter(Boolean).join(' ');
  const heat = method === 'airfry' ? 'Brush with the oil. Air-fry at 180°C in a single layer for 12 to 15 minutes, turning once, until crisp and hot in the middle.'
    : 'Cook on a hot, oiled tawa over medium heat for 3 to 4 minutes a side, until golden and cooked through.';
  const flour = list(of('flour'));
  let name; const lead = cap(list(use.filter((id) => !addedByUs.includes(id) && !['extra', 'dairy', 'flour'].includes(KIND[id])).slice(0, 3)));
  const leadHi = use.filter((id) => !addedByUs.includes(id) && !['extra', 'dairy', 'flour'].includes(KIND[id])).slice(0, 3).map((id) => ingredients[id].hi).join(' ');
  switch (shape) {
    case 'bites': name = [`${lead} ${method === 'airfry' ? 'air fryer bites' : 'tawa fry'}`, `${leadHi} ${m.hi}`];
      steps.push(prep('Cut', ' into bite-size pieces, hard vegetables smaller'), `Toss with ${curd}${withSeason}salt and spices.`, heat + top); break;
    case 'tikki': name = [`${lead} tikki`, `${leadHi} टिक्की`];
      steps.push([mash.length && `Mash the ${list(mash)}.`, all.length && prep('Finely chop or grate')].filter(Boolean).join(' '), `Mix with the ${flour}, ${curd}${withSeason}salt and spices until it holds together.`, 'Shape into small, flat tikkis.', heat); break;
    case 'chilla': name = [`${lead} chilla`, `${leadHi} चीला`];
      steps.push(`Whisk the ${flour} with ${curd}salt, spices and enough water for a pourable batter.`, `${prep('Finely chop')} Stir into the batter${season ? ` with ${season}` : ''}${has('coriander') ? (season ? ' and coriander' : ' with coriander') : ''}.`, 'Spread a ladleful on a hot, oiled tawa. Cook until the edges lift, then flip and cook the other side through.'); break;
    case 'pakora': name = [`${lead} pakora`, `${leadHi} पकोड़ा`];
      steps.push([prep('Slice'), mash.length && `Slice the ${list(mash)} thinly, or mash it if already boiled.`].filter(Boolean).join(' '), `Mix with the ${flour}, ${curd}${withSeason}salt, spices and just enough water to coat.`, 'Slide small spoonfuls into hot oil on medium heat. Fry in batches for 4 to 5 minutes until cooked through. Keep children away and never leave hot oil alone.', 'Drain on paper and eat hot.'); break;
    case 'muthia': name = [`Steamed ${lead.toLowerCase()} muthia`, `${leadHi} मुठिया`];
      steps.push(prep('Grate or finely chop'), `Mix with the ${flour}, ${curd}${withSeason}salt, spices and oil into a soft dough. Shape into short rolls.`, `Steam for 15 to 18 minutes, until a knife comes out clean.${top}`); break;
    case 'steam': name = [`Steamed ${lead.toLowerCase()}`, `भाप में पका ${leadHi}`];
      steps.push(prep('Cut', ' into even pieces'), 'Steam until just tender: about 5 minutes for soft vegetables, 10 to 12 for hard ones.', `Toss with ${curd}oil, ${withSeason}salt and spices.${top}`); break;
    case 'raw': name = [`${lead} salad`, `${leadHi} सलाद`];
      steps.push(prep('Chop', ' into small pieces'), `Toss with ${curd}${has('garlic') ? 'crushed garlic, ' : ''}${has('lemon') ? 'lemon, ' : ''}salt, chaat masala, cumin and oil.${top} Eat straight away.`); break;
    case 'stir': {
      const hard = of('hard'); const soft = of('soft'); const last = [...pulses, ...of('grain'), ...of('protein')];
      name = [`${lead} ${of('grain').length ? 'stir-fry' : 'sabzi'}`, `${leadHi} सब्ज़ी`];
      steps.push(`Warm the oil with cumin${season ? `. Add ${season}` : ''}.`);
      if (hard.length) steps.push(`Add small pieces of ${list(hard)}. Cover and cook for 8 to 10 minutes, until tender.`);
      if (soft.length) steps.push(`Add ${list(soft)}, salt and the spices. Cook on high for 4 to 5 minutes.`);
      steps.push(`${last.length ? `Add the ${list(last)}${soft.length ? '' : ', salt and the spices'} and toss for 3 minutes.` : soft.length ? 'Check the salt.' : 'Stir in the salt and spices.'}${top}`); break;
    }
    default: {
      const wet = [...pulses, ...of('grain')]; const first = [...veg, ...of('protein')];
      name = [`One-pot ${lead.toLowerCase()}`, `कुकर ${leadHi}`];
      steps.push(`Warm the oil in a pressure cooker with cumin${season ? `. Add ${season}` : ''}.${first.length ? ` Add ${list(first)}, salt and the spices, and stir for 2 minutes.` : ' Add salt and the spices.'}`);
      steps.push(wet.length ? `Add the ${beans.length ? 'soaked and rinsed' : 'rinsed'} ${list(wet)} with three times as much water. Cook for ${beans.length ? '6 to 8 whistles, until the beans crush easily between your fingers' : '3 to 4 whistles'}.` : 'Add a small cup of water and cook for 2 whistles.', `Let the pressure drop by itself, then stir.${top}`);
    }
  }
  const nuts = use.filter((id) => ['peanut', 'cashew', 'seeds', 'coconut'].includes(id));
  if (nuts.length) steps.push(`Finish with ${list(nuts)}.`);

  const spice = method === 'raw' ? [['salt', 0.2], ['chaat', 0.25], ['jeera', 0.12]] : [['salt', 0.25], ['haldi', 0.06], ['mirch', 0.12], ['jeera', 0.12], ['garam', 0.12]];
  const soak = method === 'pot' && beans.length > 0;
  const recipe = {
    id: `my-${method}-${[...use].sort().join('-')}`, en: name[0], hi: name[1], mine: true, jain: false, slots: ['breakfast', 'lunch', 'dinner'],
    minutes: m.minutes + (soak ? 20 : 0) + (method === 'stir' && of('hard').length ? 5 : 0),
    ahead: soak ? { en: `Soak the ${list(beans)} overnight`, hi: `${beans.map((id) => ingredients[id].hi).join(' और ')} रात भर भिगो दें` }
      : pulses.length && method !== 'pot' ? { en: `Boil the ${list(pulses)} first`, hi: `${pulses.map((id) => ingredients[id].hi).join(' और ')} पहले उबाल लें` } : null,
    items: [...grams].map(([id, g]) => ({ id, g, optional: false })), spices: spice.map(([id, tsp]) => ({ id, tsp })),
    sides: ['stir', 'pot'].includes(method) && !of('grain').length ? [{ id: allowed('atta') ? 'roti' : 'rice', qty: allowed('atta') ? 2 : 1, optional: true }] : [],
    steps, videos: [],
  };
  return { recipe, leftOut, addedByUs, search: `${use.slice(0, 3).map(nm).join(' ')} ${m.search}`, airFryerSaves: method === 'deep' || method === 'shallow' ? (m.oil - METHODS.airfry.oil) * 9 : 0 };
}
