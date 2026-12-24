import { recipes, byId, ingredients } from './catalog.js';
import { check, nutrition, plate } from './rules.js';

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

export function meetsGoal(recipe, slot, home) {
  const s = check(recipe, home.profile);
  return s.ok && GOALS[home.goal].test(nutrition(s), slot === 'breakfast');
}

export const options = (home, slot) => recipes.filter((r) => r.slots.includes(slot) && check(r, home.profile).ok);

function pick(home, days, d, slot, skip, random) {
  const all = days.flat().map((m) => m.dish).filter(Boolean);
  const near = [d - 1, d, d + 1].flatMap((i) => days[i] ?? []).map((m) => m.dish).filter(Boolean).map(family);
  const today = days[d].map((m) => m.dish).filter(Boolean).map((id) => lead(byId.get(id)));
  let best = null; let top = -Infinity;
  for (const r of options(home, slot)) {
    if (skip.includes(r.id)) continue;
    const score = (meetsGoal(r, slot, home) ? 10 : 0) - all.filter((id) => family(id) === family(r.id)).length * 6
      - (near.includes(family(r.id)) ? 20 : 0) - (today.includes(lead(r)) ? 3 : 0) + (home.favourites?.includes(r.id) ? 5 : 0) + random() * 2;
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
      const verdict = check(byId.get(old.dish), home.profile);
      if (verdict.ok) return { ...old };
      dropped.push({ dish: old.dish, reason: verdict.reason });
    }
    return { slot, dish: null, locked: false };
  }));
  days.forEach((day, d) => day.forEach((m) => { m.dish ??= pick(home, days, d, m.slot, [], random); }));
  return { days, dropped };
}

/** Swaps one meal. A dish the home may not eat is refused, whoever asks for it. */
export function swap(home, days, d, slot, wanted, random = Math.random) {
  const current = days[d].find((m) => m.slot === slot);
  if (wanted) {
    const recipe = byId.get(wanted);
    const verdict = recipe ? check(recipe, home.profile) : { ok: false, reason: 'not in the catalog' };
    if (!verdict.ok) return { days, ok: false, reason: verdict.reason };
  }
  const dish = wanted ?? pick(home, days, d, slot, [current.dish], random) ?? current.dish;
  return { ok: true, days: days.map((day, i) => (i === d ? day.map((m) => (m.slot === slot ? { ...m, dish, locked: !!wanted || false } : m)) : day)) };
}

export function shopping(home, days) {
  const sum = new Map();
  for (const m of days.flat()) {
    const s = m.dish && check(byId.get(m.dish), home.profile);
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
  const sum = full.flat().reduce((t, m) => { const s = check(byId.get(m.dish), home.profile); return t + (s.ok ? nutrition(s).kcal : 0); }, 0);
  return full.length ? Math.round(sum / full.length / 50) * 50 : 0;
}

/** How many slots in this plan meet the chosen goal. Shown as it is, never rounded up by relaxing a rule. */
export function coverage(home, days) {
  const meals = days.flat();
  return { filled: meals.filter((m) => m.dish).length, onGoal: meals.filter((m) => m.dish && meetsGoal(byId.get(m.dish), m.slot, home)).length, total: meals.length };
}
