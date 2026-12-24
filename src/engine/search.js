import { recipes, ingredients } from './catalog.js';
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

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };

/** Reads limits the person typed: "without onion", "in 20 minutes", "for five", "jain". */
export function parse(question) {
  let text = normalise(question);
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

const STOP = new Set('recipe recipes quick easy veg with and the for min minutes dry pot cooker healthy dish something can make what want need idea style version under without no in of to on my me a an i it is ka ki ke ya wala'.split(' '));
const tokens = (s) => s.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((t) => t.length > 2 && !STOP.has(t));

/** Literal baseline: English dish-name words only. */
export function literalRank(question) {
  const words = tokens(question);
  return rank((r) => words.filter((w) => tokens(r.en).includes(w)).length);
}

/** Alias search: dish-name words plus ingredients recognised in English, Hindi, Gujarati and common spellings. */
export function aliasRank(question) {
  const asked = parse(question);
  const words = tokens(asked.text);
  return rank((r) => {
    const name = `${r.en} ${r.hi}`.toLowerCase();
    const main = r.items.filter((i) => i.g >= 25).map((i) => i.id);
    return words.filter((w) => name.includes(w)).length * 2
      + asked.wants.filter((id) => main.includes(id)).length * 1.5
      + (asked.slot && r.slots.includes(asked.slot) ? 0.5 : 0);
  });
}

function rank(score) {
  return recipes.map((r) => ({ id: r.id, score: score(r), minutes: r.minutes }))
    .filter((x) => x.score > 0.5).sort((a, b) => b.score - a.score || a.minutes - b.minutes);
}

/** True when the question names an ingredient or a dish word we know, so alias search can be trusted. */
export function recognised(question) {
  const asked = parse(question);
  const words = tokens(asked.text).filter((w) => !['breakfast', 'lunch', 'dinner', 'jain'].includes(w));
  return asked.wants.length > 0 || recipes.some((r) => words.some((w) => tokens(r.en).includes(w)));
}

/** Reciprocal rank fusion of several ranked lists. */
export function fuse(...lists) {
  const s = new Map();
  for (const list of lists) list.forEach((x, i) => s.set(x.id, (s.get(x.id) ?? 0) + 1 / (60 + i)));
  return [...s].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
}

/** One whole recipe is one chunk, so ingredients, time and steps are never separated. */
export const chunk = (r) => [
  `${r.en} (${r.hi})`, `${r.jain ? 'Jain. ' : ''}${r.slots.join(', ')}. ${r.minutes} minutes.${r.ahead ? ` ${r.ahead.en}.` : ''}`,
  `Ingredients: ${r.items.map((i) => ingredients[i.id].en).join(', ')}.`, `Served with: ${r.sides.map((s) => s.id).join(', ') || 'nothing'}.`,
  r.steps.join(' '),
].join('\n');

export const eligible = (ranked, profile, byId) => ranked.filter((x) => check(byId.get(x.id), profile).ok);
