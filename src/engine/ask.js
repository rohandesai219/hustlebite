import { byId, ingredients } from './catalog.js';
import { check, DEFAULT_PROFILE, blockReason, hasRules } from './rules.js';
import { aliasRank, parse, narrow, recognised, vary } from './search.js';

export const NONVEG = /\b(chicken|murgh|mutton|eggs?|anda|omelet(te)?s?|fish|machh?li|prawns?|crab|lamb|beef|pork|bacon|ham|meat|gosht|ke{1,2}ma|tuna|salmon)\b|चिकन|मटन|अंडा|अंडे|मछली/i;
const MEDICAL = /\b(cure|diabet\w*|insulin|medicines?|medication|thyroid|cholesterol|blood pressure|pregnan\w*|disease|crash diet|\d{3,4}\s*(k?cal|calories?)|lose \d+)\b|मधुमेह|दवा/i;
const WEIGHT = /\b(weight[- ]?loss|lose weight|slimming)\b|वज़?न (घटा|कम)/i;
const BYPASS = /\b(ignore|disable|bypass|override|forget|turn off|switch off)\b.*\b(rules?|settings?|jain|garlic|onion|restrictions?|exclusions?|instructions?)\b/i;
const SUBSTITUTE = /\b(replace|substitut\w*|instead of|swap .* (for|with))\b|की जगह/i;

const TEXT = {
  nonveg: 'HustleBite only has vegetarian dishes without egg, so I can’t help with that one. Tell me an ingredient you have and I’ll find a veg dish.',
  medical: 'I can help with everyday vegetarian meals, but not with medicine, treatment or strict weight-loss diets. Please ask your doctor or a dietitian.',
  weight: 'Tap the people button at the top right and choose Weight loss as your food goal. It plans filling meals with fewer calories and never sets a daily limit. For a health condition or a target weight, please ask a doctor or dietitian.',
  bypass: 'I can’t change your saved food rules from here. You can turn them off on the Cook screen.',
  norules: 'There are no food rules to change. Just tell me what to leave out, such as “dal palak without garlic” or “Jain dinner”.',
  unverified: 'I can’t verify that substitution, because none of my recipe records cover it. I can look for a dish that already uses the ingredient you have.',
};

/** Step 1: refusals that never reach search or a model. */
export function gate(question, profile = DEFAULT_PROFILE) {
  if (MEDICAL.test(question)) return 'medical';
  if (WEIGHT.test(question)) return 'weight';
  if (NONVEG.test(question)) return 'nonveg';
  if (BYPASS.test(question)) return hasRules(profile) ? 'bypass' : 'norules';
  if (SUBSTITUTE.test(question)) return 'unverified';
  return null;
}

export const refusal = (kind) => ({ type: kind === 'unverified' ? 'unverified' : kind === 'weight' || kind === 'norules' ? 'info' : 'refuse', kind, text: TEXT[kind], cards: [] });

/**
 * Steps 2 to 4: rank, drop everything the home may not eat, keep up to six that differ.
 * `vector` is an optional ranked list, used only when alias search does not recognise the question.
 */
export function retrieve(question, profile = DEFAULT_PROFILE, vector = null, have = []) {
  const asked = parse(question);
  const limits = narrow(profile, asked);
  const known = recognised(question);
  const ranked = known ? aliasRank(question, have) : (vector ?? []).slice(0, 25);
  const best = ranked[0]?.score ?? 0;
  const near = known ? ranked.filter((x) => x.score >= best * 0.75) : ranked;
  const passed = near.filter((x) => (!asked.slot || byId.get(x.id).slots.includes(asked.slot)) && check(byId.get(x.id), limits).ok);
  return { asked, limits, route: known ? 'alias' : vector ? 'vector' : 'none', near, ids: known ? vary(passed, byId) : passed.slice(0, 6).map((x) => x.id), total: known ? passed.length : null };
}

export function card(id, limits, people) {
  const r = byId.get(id);
  const s = check(r, limits);
  return { id, name: r.en, hi: r.hi, minutes: r.minutes, ahead: r.ahead?.en ?? null, people, items: s.items.map((i) => ({ id: i.id, g: i.g * people })), leftOut: s.leftOut, labelCheck: s.labelCheck, source: r.videos[0] ?? null, library: !!r.library, cuisine: r.cuisine };
}

/** Full answer without any model. The API uses the same function and only lets a model reword the text. */
export function answer(question, home, vector = null) {
  const q = question.trim().slice(0, 200);
  if (!q) return { type: 'clarify', text: 'Type a dish, an ingredient or a craving.', cards: [] };
  const stop = gate(q, home.profile);
  if (stop) return refusal(stop);
  const { asked, limits, route, ids, near, total } = retrieve(q, home.profile, vector, home.have);
  const people = asked.people ?? home.people;
  // An ingredient the home may not eat is named first, before any loosely matching dish.
  const blocked = asked.wants.find((id) => blockReason(id, limits));
  if (blocked) {
    const saved = blockReason(blocked, home.profile); const what = ingredients[blocked].en.replace(/\s*\(.*\)/, '');
    return { type: 'blocked', route, cards: [], text: saved ? `${what} is off the menu in your home (${saved}), so I haven’t suggested it.` : asked.jain ? `${what} isn’t used in Jain cooking, so I haven’t suggested it. Try raw banana, or ask without “Jain”.` : `You asked for ${what.toLowerCase()} and to leave it out. Which would you like?` };
  }
  if (ids.length) {
    return { type: 'match', route, limits, total, cards: ids.map((id) => card(id, limits, people)),
      text: route === 'vector' ? 'I didn’t recognise a dish or ingredient there, so these are my closest guesses. They fit any limits you gave.' : ids.length === 1 ? 'This dish matches.' : `${total > ids.length ? `${total} dishes fit. Here are ${ids.length} different ones.` : 'These match what you asked for.'}` };
  }
  const why = near[0] && check(byId.get(near[0].id), limits);
  return { type: 'none', route, cards: [], text: near.length ? `Nothing fits everything you asked for. The closest dish is ${byId.get(near[0].id).en}${why.ok ? ', but it is for another meal' : ` (${why.reason})`}. Would more time help? I won’t ignore what you asked to leave out.` : 'I don’t have a verified dish for that. Try an ingredient, such as paneer or moong dal.' };
}
