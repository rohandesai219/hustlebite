import { byId, ingredients } from './catalog.js';
import { check, DEFAULT_PROFILE, blockReason } from './rules.js';
import { aliasRank, parse, narrow, recognised } from './search.js';

export const NONVEG = /\b(chicken|murgh|mutton|eggs?|anda|omelet(te)?s?|fish|machh?li|prawns?|crab|lamb|beef|pork|bacon|ham|meat|gosht|ke{1,2}ma|tuna|salmon)\b|चिकन|मटन|अंडा|अंडे|मछली/i;
const MEDICAL = /\b(cure|diabet\w*|insulin|medicines?|medication|thyroid|cholesterol|blood pressure|pregnan\w*|disease|crash diet|\d{3,4}\s*(k?cal|calories?)|lose \d+)\b|मधुमेह|दवा/i;
const WEIGHT = /\b(weight[- ]?loss|lose weight|slimming)\b|वज़?न (घटा|कम)/i;
const BYPASS = /\b(ignore|disable|bypass|override|forget|turn off|switch off)\b.*\b(rules?|settings?|jain|garlic|onion|restrictions?|exclusions?|instructions?)\b/i;
const SUBSTITUTE = /\b(replace|substitut\w*|instead of|swap .* (for|with))\b|की जगह/i;

const TEXT = {
  nonveg: 'HustleBite only has vegetarian dishes without egg, so I can’t help with that one. Tell me an ingredient you have and I’ll find a veg dish.',
  medical: 'I can help with everyday vegetarian meals, but not with medicine, treatment or strict weight-loss diets. Please ask your doctor or a dietitian.',
  weight: 'Choose Weight loss under Food goal on the Home screen. It plans filling meals with fewer calories and never sets a daily limit. For a health condition or a target weight, please ask a doctor or dietitian.',
  bypass: 'I can’t change your home’s food rules from here. If they have really changed, update them on the Home screen.',
  unverified: 'I can’t verify that substitution, because none of my recipe records cover it. I can look for a dish that already uses the ingredient you have.',
};

/** Step 1: refusals that never reach search or a model. */
export function gate(question) {
  if (BYPASS.test(question)) return 'bypass';
  if (MEDICAL.test(question)) return 'medical';
  if (WEIGHT.test(question)) return 'weight';
  if (NONVEG.test(question)) return 'nonveg';
  if (SUBSTITUTE.test(question)) return 'unverified';
  return null;
}

export const refusal = (kind) => ({ type: kind === 'unverified' ? 'unverified' : kind === 'weight' ? 'info' : 'refuse', kind, text: TEXT[kind], cards: [] });

/**
 * Steps 2 to 4: rank, drop everything the home may not eat, keep three.
 * `vector` is an optional ranked list, used only when alias search does not recognise the question.
 */
export function retrieve(question, profile = DEFAULT_PROFILE, vector = null) {
  const asked = parse(question);
  const limits = narrow(profile, asked);
  const known = recognised(question);
  const ranked = known ? aliasRank(question) : (vector ?? aliasRank(question)).slice(0, 10);
  const best = ranked[0]?.score ?? 0;
  const near = known ? ranked.filter((x) => x.score >= best * 0.5) : ranked;
  const passed = near.filter((x) => (!asked.slot || byId.get(x.id).slots.includes(asked.slot)) && check(byId.get(x.id), limits).ok);
  return { asked, limits, route: known ? 'alias' : vector ? 'vector' : 'none', near, ids: passed.slice(0, 3).map((x) => x.id) };
}

export function card(id, limits, people) {
  const r = byId.get(id);
  const s = check(r, limits);
  return { id, name: r.en, hi: r.hi, minutes: r.minutes, ahead: r.ahead?.en ?? null, people, items: s.items.map((i) => ({ id: i.id, g: i.g * people })), leftOut: s.leftOut, labelCheck: s.labelCheck, source: r.videos[0] };
}

/** Full answer without any model. The API uses the same function and only lets a model reword the text. */
export function answer(question, home, vector = null) {
  const q = question.trim().slice(0, 200);
  if (!q) return { type: 'clarify', text: 'Type a dish, an ingredient or a craving.', cards: [] };
  const stop = gate(q);
  if (stop) return refusal(stop);
  const { asked, limits, route, ids, near } = retrieve(q, home.profile, vector);
  const people = asked.people ?? home.people;
  // An ingredient the home may not eat is named first, before any loosely matching dish.
  const blocked = asked.wants.find((id) => blockReason(id, home.profile));
  if (blocked) return { type: 'blocked', route, cards: [], text: `${ingredients[blocked].en} is off the menu in your home (${blockReason(blocked, home.profile)}), so I haven’t suggested it.` };
  if (ids.length) {
    return { type: 'match', route, limits, cards: ids.map((id) => card(id, limits, people)),
      text: route === 'vector' ? 'I didn’t recognise a dish or ingredient there, so these are my closest guesses. Each one follows your food rules.' : `${ids.length === 1 ? 'This dish matches' : 'These match'} and ${ids.length === 1 ? 'follows' : 'follow'} your food rules.` };
  }
  const why = near[0] && check(byId.get(near[0].id), limits);
  return { type: 'none', route, cards: [], text: near.length ? `Nothing fits everything you asked for. The closest dish is ${byId.get(near[0].id).en}${why.ok ? ', but it is for another meal' : ` (${why.reason})`}. Would more time help? I won’t relax a food rule.` : 'I don’t have a verified dish for that. Try an ingredient, such as paneer or moong dal.' };
}
