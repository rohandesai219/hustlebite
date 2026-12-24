import { everyDish, ingredients } from './catalog.js';
import { check } from './rules.js';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const EXTRA_ALIASES = {
  onion: ['pyaj', 'pyaaz', 'pyaz'], garlic: ['lehsun', 'lahsun', 'lasan'], brinjal: ['baigan', 'baingan'],
  rajma: ['kidney beans?'], kalachana: ['kaala chana'], rawbanana: ['raw banana', 'plantains?'],
};
/** Longest alias first, so "raw banana" wins over "banana" and "moong dal" over "moong". */
const MATCHERS = Object.entries(ingredients)
  .flatMap(([id, i]) => [
    esc(i.en.replace(/\s*\(.*\)/, '').toLowerCase()), esc(i.hi), ...(i.gu ? [esc(i.gu)] : []), ...i.aliases, ...(EXTRA_ALIASES[id] ?? []),
  ].map((src) => ({ id, src })))
  .sort((a, b) => b.src.length - a.src.length)
  .map((m) => ({ ...m, re: new RegExp(`(?<![\\p{L}\\p{M}])(?:${m.src})s?(?![\\p{L}\\p{M}])`, 'giu') }));

/** Spelling variants of dish words, folded before anything else reads the question. */
const NORMAL = [[/\b(dhal|daal)\b/gi, 'dal'], [/\bkhichri\b/gi, 'khichdi'], [/\bchawal\b/gi, 'rice'], [/\bcheela\b/gi, 'chilla'], [/\bnashta\b/gi, 'breakfast']];
export const normalise = (q) => NORMAL.reduce((s, [re, to]) => s.replace(re, to), q.normalize('NFC').trim().replace(/\s+/g, ' '));

export function findIngredients(text) {
  let rest = text;
  const found = [];
  for (const { id, re } of MATCHERS) {
    if (rest.match(re)) { found.push(id); rest = rest.replace(re, ' '); }
  }
  return [...new Set(found)];
}

const AMOUNT = /\b\d+([.,/]\d+)?\s*(kg|kilos?|g|gms?|grams?|l|litres?|liters?|ml|pcs?|pieces?|packets?|packs?|bunch(es)?|cups?)?\b|\b(fresh|some|a|an|few|little)\b|[½¼¾]/gi;
/** The one ingredient a typed item names, or null. "aloo 1 kg" is potato, but "rice flour" is not rice. */
export function exactIngredient(text) {
  const t = text.normalize('NFC').replace(AMOUNT, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const hit = MATCHERS.find(({ re }) => { re.lastIndex = 0; const m = re.exec(t); re.lastIndex = 0; return m && m[0].length === t.length; });
  return hit?.id ?? null;
}

/** Everyday words for things our records call something else. */
const MEANS = [
  [/\bone[- ]pot\b/gi, 'onepot'], [/\bhigh[- ]protein|protein[- ]rich\b/gi, 'highprotein'], [/\boil[- ]free|no oil|zero oil\b/gi, 'oilfree'], [/\bsweet potato(es)?/gi, 'shakarkand'], [/\bsouth\b(?! indian)/gi, 'south indian'],
  [/\b(yogh?urt|dahi)\b/gi, 'yoghurt'], [/\b(lunch ?box|dabba|tiffin box)\b/gi, 'tiffin lunchbox'], [/\b(crispy|crunchy|crisp)\b/gi, 'crispy crisp'], [/\b(vrat|upvas|fasting|farali)\b/gi, 'fasting'],
  [/\b(guests?|party|festive|special)\b/gi, 'guests'], [/\b(rainy|cold|winter|sick|unwell)\b/gi, 'warm'], [/\b(summer|hot day|garmi)\b/gi, 'cool light'], [/\b(marathi|konkani)\b/gi, 'maharashtrian'], [/\bbangla\b/gi, 'bengali'], [/\bpunjab\b/gi, 'punjabi'],
];
const widen = (q) => MEANS.reduce((s, [re, to]) => s.replace(re, to), q);

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };

/** Reads limits the person typed: "without onion", "in 20 minutes", "for five", "jain". */
export function parse(question) {
  let text = widen(normalise(question));
  const avoid = [];
  const take = (re) => { text = text.replace(re, (_, part) => { avoid.push(...findIngredients(part)); return ' '; }); };
  take(/\b(?:without|no|minus|avoid)\s+((?:[\p{L}\p{M}]+(?:\s*(?:,|\/|\bor\b|\band\b|\bno\b)\s*)?){1,4}?)(?=\s+(?:under|in|within|for|and no|dish|recipe|breakfast|dinner|lunch)\b|[.?!]|$)/giu);
  take(/((?:[\p{L}\p{M}]+\s+){1,3})(?:ke\s+)?bina\b/giu);
  const noSoak = /\b(?:no|without)\s+(?:overnight\s+)?soak/i.test(question);
  const time = question.match(/(\d+)\s*(?:-\s*)?(?:min|minutes?|मिनट)/i);
  const quick = /\bquick|jaldi\b/i.test(question);
  const people = question.match(/\bfor\s+(\d+|one|two|three|four|five|six|seven|eight)\b(?!\s*min)/i);
  const slot = /\bbreakfast\b|नाश्ता/i.test(text) ? 'breakfast' : /\b(lunch|dinner)\b/i.exec(text)?.[1].toLowerCase() ?? null;
  return {
    text, avoid, slot, jain: /\bjain\b|जैन/i.test(question),
    maxMinutes: time ? +time[1] : quick ? 30 : null, noSoak: noSoak || quick,
    people: people ? WORDS[people[1].toLowerCase()] ?? +people[1] : null,
    wants: findIngredients(text),
  };
}

/** The home's rules, tightened by what this question asks for. Never loosened. */
export function narrow(profile, asked, { homeTime = false } = {}) {
  return {
    ...profile, jain: profile.jain || asked.jain, avoid: [...new Set([...profile.avoid, ...asked.avoid])],
    maxMinutes: Math.min(homeTime ? profile.maxMinutes : 999, asked.maxMinutes ?? 999),
    allowSoaking: homeTime ? profile.allowSoaking && !asked.noSoak : !asked.noSoak,
  };
}

const STOP = new Set('recipe recipes quick easy veg vegetable vegetables vegetarian with and the for min minutes dry cooker dish dishes food meal meals ideas idea something some can make want need style version under without from not no in of to on or my me have use what eat day time a an i it is ka ki ke ko aur ya wala wali kuch style based'.split(' '));
const tokens = (s) => s.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((t) => t.length > 2 && !STOP.has(t));
const stem = (t) => (t.length > 4 ? t.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1') : t);

/** What each dish can be found by. Built once. */
const INDEX = everyDish().map((r) => ({
  r, name: new Set(tokens(widen(`${r.en} ${r.hi}`)).map(stem)), nameText: widen(`${r.en} ${r.hi}`).toLowerCase(),
  about: new Set(tokens(widen(`${r.kind} ${r.cuisine} ${r.tags}`)).map(stem)), main: new Set(r.items.filter((i) => i.g >= 20 || (!i.optional && i.g >= 10)).map((i) => i.id)),
}));
const KNOWN = new Set(INDEX.flatMap((x) => [...x.name, ...x.about]));
const BUSY = ['curry', 'sabzi', 'masala', 'warm', 'light', 'cool', 'soft', 'snack', 'evening'];

/** Literal baseline: English dish-name words only. */
export function literalRank(question) {
  const words = tokens(question).map(stem);
  return rank((x) => words.filter((w) => tokens(x.r.en).map(stem).includes(w)).length);
}

/**
 * Alias search: dish-name words, ingredients in English, Hindi, Gujarati and common spellings, and the
 * cuisine, dish type and texture each record is tagged with. `have` breaks ties towards the kitchen list.
 */
export function aliasRank(question, have = []) {
  const asked = parse(question);
  const words = [...new Set(tokens(asked.text).map(stem))].filter((w) => !['breakfast', 'lunch', 'dinner', 'jain'].includes(w));
  // Only limits, such as "Jain breakfast without besan": every dish is a candidate and the rule check decides.
  if (!words.length && !asked.wants.length) return onlyLimits(asked) ? rank((x) => (asked.slot && !x.r.slots.includes(asked.slot) ? 0 : 1 + Math.min(have.filter((id) => x.main.has(id)).length, 3) * 0.4 + (x.r.library ? 0 : 0.2))) : [];
  return rank((x) => {
    const inName = words.filter((w) => x.name.has(w) || (w.length > 4 && x.nameText.includes(w))).length;
    const inAbout = words.filter((w) => !x.name.has(w) && x.about.has(w)).reduce((s, w) => s + (BUSY.includes(w) ? 0.75 : 1.5), 0);
    const got = asked.wants.filter((id) => x.main.has(id)).length;
    const missing = asked.wants.length - got;
    const slot = asked.slot ? (x.r.slots.includes(asked.slot) ? 0.5 : -2) : 0;
    const base = inName * 2 + inAbout + got * 2.5 - (asked.wants.length > 1 ? missing : missing * 0.5) + slot;
    return base > 0.5 ? base + Math.min(have.filter((id) => x.main.has(id)).length, 3) * 0.4 + (x.r.library ? 0 : 0.2) : 0;
  });
}

function rank(score) {
  return INDEX.map((x) => ({ id: x.r.id, score: score(x), minutes: x.r.minutes }))
    .filter((x) => x.score > 0.5).sort((a, b) => b.score - a.score || a.minutes - b.minutes || (a.id < b.id ? -1 : 1));
}

/**
 * Picks a varied handful. Better matches still win, but among near-equal ones each repeat of a dish type,
 * a base or a main ingredient counts against the next, so "Gujarati breakfast" isn't six dhoklas.
 */
export function vary(ranked, byId, n = 6) {
  const pool = ranked.slice(0, 300).map((x, i) => ({ ...x, i })); const picked = []; const count = new Map();
  const traits = (id) => { const r = byId.get(id); const main = [...r.items].sort((a, b) => b.g - a.g).slice(0, 2).map((x) => x.id); return [`k:${r.kind}`, `k:${r.kind}:${main[0]}`, ...main]; };
  for (const x of pool) x.traits = traits(x.id);
  while (picked.length < n && pool.length) {
    let best = 0; let top = -Infinity;
    pool.forEach((x, k) => { const v = x.score * 2 - x.traits.reduce((s, t) => s + (count.get(t) ?? 0), 0) * 0.35 - x.i * 0.0005; if (v > top) { top = v; best = k; } });
    const [x] = pool.splice(best, 1); picked.push(x.id); for (const t of x.traits) count.set(t, (count.get(t) ?? 0) + 1);
  }
  return picked;
}

const onlyLimits = (a) => !!(a.slot || a.jain || a.maxMinutes || a.noSoak || a.avoid.length);

/** True when the question names an ingredient, a dish or a word our records are tagged with. */
export function recognised(question) {
  const asked = parse(question);
  const words = tokens(asked.text).map(stem).filter((w) => !['breakfast', 'lunch', 'dinner', 'jain'].includes(w));
  return asked.wants.length > 0 || words.some((w) => KNOWN.has(w)) || (!words.length && onlyLimits(asked));
}

/** Reciprocal rank fusion of several ranked lists. */
export function fuse(...lists) {
  const s = new Map();
  for (const list of lists) list.forEach((x, i) => s.set(x.id, (s.get(x.id) ?? 0) + 1 / (60 + i)));
  return [...s].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
}

/** One whole recipe is one chunk, so ingredients, time and steps are never separated. */
export const chunk = (r) => [
  `${r.en} (${r.hi})`, `${r.jain ? 'Jain. ' : ''}${r.cuisine} ${r.kind}. ${r.tags}. ${r.slots.join(', ')}. ${r.minutes} minutes.${r.ahead ? ` ${r.ahead.en}.` : ''}`,
  `Ingredients: ${r.items.map((i) => ingredients[i.id].en).join(', ')}.`, `Served with: ${r.sides.map((s) => s.id).join(', ') || 'nothing'}.`,
  r.steps.join(' '),
].join('\n');

export const eligible = (ranked, profile, byId) => ranked.filter((x) => check(byId.get(x.id), profile).ok);
