import { recipes, byId, ingredients } from './catalog.js';
import { check, hasRules, nutrition, plate } from './rules.js';

/** What the person asked this one meal to leave out ("Jain", "without garlic"), kept with the meal so the cook's message says it too. */
export function skipOf(limits) {
  if (!limits || !hasRules(limits)) return null;
  const { jain, noOnionGarlic, noGreens, avoid } = limits;
  return { jain, noOnionGarlic, noGreens, avoid };
}

/** The home as it applies to one meal: saved settings plus whatever was asked for that meal. */
export function homeFor(m, home) {
  const k = m?.skip; const p = home.profile;
  if (!k) return home;
  return { ...home, profile: { ...p, jain: p.jain || k.jain, noOnionGarlic: p.noOnionGarlic || k.noOnionGarlic, noGreens: p.noGreens || k.noGreens, avoid: [...new Set([...p.avoid, ...k.avoid])] } };
}

/** Re-checks a planned meal. `anyTime` marks one the person added knowing it runs over their time limit; food rules still apply. */
export const mealCheck = (m, home) => check(byId.get(m.dish), homeFor(m, home).profile, { ignoreTime: !!m.anyTime });

export const SLOTS = ['breakfast', 'lunch', 'dinner'];
export const GOALS = {
  balanced: { name: 'Balanced', rule: '45 to 65% of calories from carbs, 12% or more from protein, 35% or less from fat',
    test: (n) => { const c = (n.carbs * 4) / n.kcal; return c >= 0.45 && c <= 0.65 && (n.protein * 4) / n.kcal >= 0.12 && (n.fat * 9) / n.kcal <= 0.35; } },
  protein: { name: 'Protein rich', rule: 'At least 20 g protein, or 16 g at breakfast', test: (n, b) => n.protein >= (b ? 16 : 20) },
  proteinCarbs: { name: 'Protein + carbs', rule: 'At least 18 g protein and 65 g carbs, or 14 g and 40 g at breakfast', test: (n, b) => n.protein >= (b ? 14 : 18) && n.carbs >= (b ? 40 : 65) },
  fibre: { name: 'High fibre', rule: 'At least 12 g fibre, or 8 g at breakfast', test: (n, b) => n.fibre >= (b ? 8 : 12) },
  // A floor as well as a ceiling, so the plan can't chase the lowest number. Not a medical diet.
  weightLoss: { name: 'Weight loss', rule: '300 to 500 kcal with at least 15 g protein and 7 g fibre, or 250 to 400 kcal, 12 g and 5 g at breakfast',
    test: (n, b) => (b ? n.kcal >= 250 && n.kcal <= 400 && n.protein >= 12 && n.fibre >= 5 : n.kcal >= 300 && n.kcal <= 500 && n.protein >= 15 && n.fibre >= 7) },
};

/** "Palak paneer" and "Jain palak paneer" count as the same dish when avoiding repeats. */
const family = (id) => id.replace(/^j-/, '');
const lead = (r) => [...r.items].sort((a, b) => ingredients[b.id].per100.protein * b.g - ingredients[a.id].per100.protein * a.g)[0].id;

export function meetsGoal(recipe, slot, home, anyTime = false) {
  const s = check(recipe, home.profile, { ignoreTime: anyTime });
  return s.ok && GOALS[home.goal].test(nutrition(s), slot === 'breakfast');
}

/** Used in small amounts or assumed to be in every kitchen, so never listed as "also needs". */
export const BASICS = ['oil', 'ghee', 'ginger', 'chilli', 'coriander', 'curryleaf', 'lemon', 'garlic', 'sugar'];

/** Which of the ingredients at home a dish uses, and which main ones are still missing. */
export function kitchenMatch(recipe, home) {
  const s = check(recipe, home.profile, { ignoreTime: true });
  if (!s.ok) return { uses: [], needs: [] };
  const have = home.have ?? [];
  const optional = new Set(recipe.items.filter((i) => i.optional).map((i) => i.id));
  return {
    uses: have.filter((id) => plate(s).some((i) => i.id === id)),
    needs: s.items.map((i) => i.id).filter((id) => !have.includes(id) && !BASICS.includes(id) && !optional.has(id)),
  };
}
const kitchenScore = (recipe, home) => {
  if (!home.have?.length) return 0;
  const { uses, needs } = kitchenMatch(recipe, home);
  return uses.length ? 6 + Math.min(uses.length, 3) * 5 - Math.min(needs.length, 4) : 0;
};

export const options = (home, slot) => recipes.filter((r) => r.slots.includes(slot) && check(r, home.profile).ok);

function pick(home, days, d, slot, skip, random) {
  const all = days.flat().map((m) => m.dish).filter(Boolean);
  const near = [d - 1, d, d + 1].flatMap((i) => days[i] ?? []).map((m) => m.dish).filter(Boolean).map(family);
  const today = days[d].map((m) => m.dish).filter(Boolean).map((id) => lead(byId.get(id)));
  let best = null; let top = -Infinity;
  for (const r of options(home, slot)) {
    if (skip.includes(r.id)) continue;
    const score = (meetsGoal(r, slot, home) ? 10 : 0) - all.filter((id) => family(id) === family(r.id)).length * 7
      - (near.includes(family(r.id)) ? 20 : 0) - (today.includes(lead(r)) ? 3 : 0) + (home.favourites?.includes(r.id) ? 5 : 0) + kitchenScore(r, home) + random() * 2;
    if (score > top) { top = score; best = r.id; }
  }
  return best;
}

/** Builds a plan. Locked meals stay only if they still pass every rule. */
export function makePlan(home, previous, random = Math.random) {
  const dropped = [];
  const days = Array.from({ length: home.days }, (_, d) => SLOTS.map((slot) => {
    const old = previous?.[d]?.find((m) => m.slot === slot);
    if (old?.locked && old.dish) {
      const verdict = mealCheck(old, home);
      if (verdict.ok) return { ...old };
      dropped.push({ dish: old.dish, reason: verdict.reason });
    }
    return { slot, dish: null, locked: false };
  }));
  days.forEach((day, d) => day.forEach((m) => { m.dish ??= pick(home, days, d, m.slot, [], random); }));
  return { days, dropped };
}

/** Swaps one meal. A dish the home may not eat is refused, whoever asks for it. */
export function swap(base, days, d, slot, wanted, { anyTime = false, random = Math.random, skip } = {}) {
  const current = days[d].find((m) => m.slot === slot);
  // A swapped meal keeps what it was asked to leave out, unless the new dish brings its own answer.
  const keep = skip === undefined ? current.skip : skip;
  const home = homeFor({ skip: keep }, base);
  if (wanted) {
    const recipe = byId.get(wanted);
    const verdict = recipe ? check(recipe, home.profile, { ignoreTime: anyTime }) : { ok: false, reason: 'not in the catalog' };
    // `timeOnly` tells the screen it may offer "Add anyway". A food rule never gets that offer.
    if (!verdict.ok) return { days, ok: false, reason: verdict.reason, timeOnly: !!recipe && check(recipe, home.profile, { ignoreTime: true }).ok };
  }
  const dish = wanted ?? pick(home, days, d, slot, [current.dish], random) ?? current.dish;
  return { ok: true, days: days.map((day, i) => (i === d ? day.map((m) => (m.slot === slot ? { slot, dish, locked: !!wanted, ...(anyTime && { anyTime }), ...(keep && { skip: keep }) } : m)) : day)) };
}

/**
 * Every dish that could replace this meal, best first. `matches` use something from the kitchen list;
 * `others` don't. All of them already pass the home's food rules and time limit.
 */
export function swapChoices(base, days, d, slot) {
  const meal = days[d].find((m) => m.slot === slot); const current = meal.dish; const home = homeFor(meal, base);
  const all = options(home, slot).filter((r) => r.id !== current).map((r) => {
    const onGoal = meetsGoal(r, slot, home);
    const day = days.findIndex((ms) => ms.some((m) => m.dish && family(m.dish) === family(r.id) && !(ms === days[d] && m.slot === slot)));
    return { id: r.id, ...kitchenMatch(r, home), onGoal, plannedDay: day < 0 ? null : day,
      score: kitchenScore(r, home) + (onGoal ? 3 : 0) + (home.favourites?.includes(r.id) ? 2 : 0) - (day < 0 ? 0 : 4) };
  }).sort((a, b) => b.score - a.score || byId.get(a.id).minutes - byId.get(b.id).minutes);
  return home.have?.length ? { matches: all.filter((x) => x.uses.length), others: all.filter((x) => !x.uses.length) } : { matches: [], others: all };
}

export const emptyPlan = (days) => Array.from({ length: days }, () => SLOTS.map((slot) => ({ slot, dish: null, locked: false })));

export function shopping(home, days) {
  const sum = new Map();
  for (const m of days.flat()) {
    const s = m.dish && mealCheck(m, home);
    if (s?.ok) for (const { id, g } of plate(s)) sum.set(id, (sum.get(id) ?? 0) + g * home.people);
  }
  const aisles = new Map();
  for (const [id, g] of [...sum].sort((a, b) => b[1] - a[1])) {
    const a = ingredients[id].aisle;
    aisles.set(a, [...(aisles.get(a) ?? []), { id, g }]);
  }
  return [...aisles];
}

/** Average planned calories per person per day, for days where every meal is filled. */
export function dailyCalories(home, days) {
  const full = days.filter((d) => d.every((m) => m.dish));
  const sum = full.flat().reduce((t, m) => { const s = mealCheck(m, home); return t + (s.ok ? nutrition(s).kcal : 0); }, 0);
  return full.length ? Math.round(sum / full.length / 50) * 50 : 0;
}

/** How many slots in this plan meet the chosen goal. Shown as it is, never rounded up by relaxing a rule. */
export function coverage(home, days) {
  const meals = days.flat();
  return { filled: meals.filter((m) => m.dish).length, onGoal: meals.filter((m) => m.dish && meetsGoal(byId.get(m.dish), m.slot, homeFor(m, home), m.anyTime)).length, total: meals.length };
}
