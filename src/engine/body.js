import { recipes, byId, ingredients } from './catalog.js';
import { blockReason, check, nutrition } from './rules.js';

/**
 * Daily calories, macros and a time estimate for one healthy adult. An estimate, not medical advice.
 * Resting energy: Mifflin-St Jeor (1990), from adults aged 19 to 78. It misses by more than 10% for about one person in three.
 * Weight ranges: Indian consensus BMI, healthy 18.5 to 22.9, overweight from 23, obesity from 25.
 */
export const ACTIVITY = {
  sedentary: { name: 'Sedentary', hint: 'Mostly sitting, little exercise', factor: 1.2 },
  light: { name: 'Light', hint: 'On your feet some of the day, or light exercise 1 to 3 days a week', factor: 1.375 },
  moderate: { name: 'Moderate', hint: 'Exercise 3 to 5 days a week', factor: 1.55 },
  high: { name: 'High', hint: 'Hard exercise 6 to 7 days a week, or physical work', factor: 1.725 },
};
/** Loss: the smaller of a share of daily needs and a fixed cap. Gain: a small surplus. There is no faster choice on purpose. */
export const PACE = {
  gentle: { name: 'Gentle', share: 0.1, cap: 250, gain: 300 },
  steady: { name: 'Steady', share: 0.2, cap: 500, gain: 450 },
};
const FLOOR = { female: 1200, male: 1500 };
const PROTEIN = { lose: 1.2, maintain: 0.9, gain: 1.4 }; // g per kg
export const KCAL_PER_KG = 7700;
const round = (x, to = 10) => Math.round(x / to) * to;

export const bmi = (kg, cm) => kg / (cm / 100) ** 2;
export const kgAt = (b, cm) => b * (cm / 100) ** 2;
export const bmr = ({ sex, kg, cm, age }) => 10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : -161);
export const tdee = (p) => bmr(p) * ACTIVITY[p.activity].factor;
/** Lowest and highest healthy weight for a height, rounded inwards. */
export const healthy = (cm) => [Math.ceil(kgAt(18.5, cm)), Math.floor(kgAt(22.9, cm))];

/** What is missing or out of range, field by field. Null when the form can be used. */
export function problems(p) {
  const out = {}; const num = (x) => typeof x === 'number' && Number.isFinite(x);
  if (!num(p.age) || p.age <= 0 || p.age > 110) out.age = 'Enter your age in years.';
  if (!['male', 'female'].includes(p.sex)) out.sex = 'Choose one. The formula needs it.';
  if (!num(p.cm) || p.cm < 120 || p.cm > 220) out.cm = 'Enter a height between 120 and 220 cm (3 ft 11 in to 7 ft 3 in).';
  if (!num(p.kg) || p.kg < 30 || p.kg > 250) out.kg = 'Enter a weight between 30 and 250 kg.';
  if (!ACTIVITY[p.activity]) out.activity = 'Choose the closest one.';
  if (!['lose', 'maintain', 'gain'].includes(p.goal)) out.goal = 'Choose a goal.';
  if (!Object.keys(out).length && p.goal !== 'maintain' && !p.condition && p.age >= 18) {
    const [low] = healthy(p.cm); const top = Math.floor(kgAt(24.9, p.cm)); const b = bmi(p.kg, p.cm);
    if (p.goal === 'lose' && b < 18.5) out.goal = 'You are already below the healthy range for your height, so this page won’t plan weight loss. Choose Maintain or Gain, and please see a doctor if you are losing weight without trying.';
    else if (p.goal === 'gain' && b >= 24.9) out.goal = `You are already above ${top} kg, the most this page plans a gain to at your height. If you want to build muscle, ask a dietitian or a trainer.`;
    else if (p.goal === 'lose' && p.kg - low < 1) out.goal = `You are already at the lower end of the healthy range for your height. Choose Maintain weight.`;
    else if (!num(p.target)) out.target = 'Enter your target weight.';
    else if (p.goal === 'lose' && p.target >= p.kg) out.target = 'For weight loss, the target has to be below your weight now.';
    else if (p.goal === 'lose' && p.target < low) out.target = `The lowest target here is ${low} kg. Below that you would be underweight for your height.`;
    else if (p.goal === 'gain' && p.target <= p.kg) out.target = 'To gain weight, the target has to be above your weight now.';
    else if (p.goal === 'gain' && p.target > top) out.target = `The highest target here is ${top} kg for your height.`;
  }
  return Object.keys(out).length ? out : null;
}

/** People this page must not give numbers to. */
export const stop = (p) => (p.age < 18 ? 'age' : p.condition ? 'condition' : null);

/** Calories to eat at a given weight. Never below the floor, and never more than the pace allows. */
export function intake(p, kg = p.kg) {
  const need = tdee({ ...p, kg }); const pace = PACE[p.pace] ?? PACE.gentle;
  if (p.goal === 'maintain') return { need, eat: need, gap: 0, floored: false };
  if (p.goal === 'gain') return { need, eat: need + pace.gain, gap: pace.gain, floored: false };
  const want = Math.min(need * pace.share, pace.cap); const eat = Math.max(need - want, Math.min(need, FLOOR[p.sex]));
  return { need, eat, gap: need - eat, floored: need - want < FLOOR[p.sex] };
}

/**
 * Weeks to the target. Needs are worked out again every week as weight changes and calories are reset every 4 weeks,
 * because the fixed "7,700 kcal a kilo" sum promises results too early. `keep` is how much of the gap really happens.
 */
export function timeline(p, keep = 1) {
  const path = [{ week: 0, kg: p.kg }]; let kg = p.kg; const down = p.goal === 'lose'; let eat = intake(p).eat;
  for (let week = 1; week <= 260; week++) {
    if ((week - 1) % 4 === 0) eat = intake(p, kg).eat;
    const step = ((eat - tdee({ ...p, kg })) * keep * 7) / KCAL_PER_KG;
    if (Math.abs(step) < 0.03) return { weeks: null, stuck: kg, path };
    kg += step; path.push({ week, kg });
    if (down ? kg <= p.target : kg >= p.target) return { weeks: week, path };
  }
  return { weeks: null, stuck: kg, path };
}

export function macros(p, eat) {
  const ref = Math.min(p.kg, kgAt(22.9, p.cm)); // extra body fat doesn't need extra protein
  const protein = Math.min(Math.max(PROTEIN[p.goal] * ref, (eat * 0.12) / 4), (eat * 0.25) / 4); const fat = (eat * 0.27) / 9; const carbs = (eat - protein * 4 - fat * 9) / 4;
  return { protein: round(protein, 5), fat: round(fat, 5), carbs: round(carbs, 5), fibre: Math.min(40, round((eat * 15) / 1000, 5)) };
}

/** Everything the page shows, or why it shows nothing. */
export function bodyPlan(input) {
  const why = stop(input); if (why) return { stop: why };
  if (problems(input)) return { stop: 'form' };
  const b = bmi(input.kg, input.cm); const p = { ...input, pace: input.goal === 'lose' && b < 23 ? 'gentle' : input.pace ?? 'gentle' };
  const { need, eat, gap, floored } = intake(p); const out = {
    p, bmi: b, band: b < 18.5 ? 'under' : b < 23 ? 'healthy' : b < 25 ? 'over' : 'high', healthy: healthy(p.cm), onlyGentle: p.goal === 'lose' && b < 23,
    bmr: round(bmr(p)), need: round(need), eat: round(eat), floored, macros: macros(p, eat), older: p.age >= 65,
  };
  out.gap = Math.abs(out.need - out.eat); if (p.goal === 'maintain') return out;
  if (gap < 75) return { ...out, tight: true };
  const best = timeline(p); const slow = timeline(p, 0.75); const first = p.goal === 'lose' && (p.kg - p.target) / p.kg > 0.07 ? Math.round(p.kg * 0.95 * 2) / 2 : null;
  // A brisk 30-minute walk uses about 1.25 kcal per kg more than sitting. It can carry part of the gap.
  const walk = p.goal === 'lose' ? Math.min(round(p.kg * 1.25), Math.floor((out.gap - 50) / 10) * 10) : 0;
  return { ...out, best, slow, first: first && { kg: first, week: best.path.find((x) => x.kg <= first)?.week ?? null }, rate: Math.abs(best.path[Math.min(4, best.path.length - 1)].kg - p.kg) / Math.min(4, best.path.length - 1), walk: walk >= 40 ? walk : 0 };
}

/** Weight at a few evenly spread points, from now to the target. */
export function checkpoints(path, n = 4) {
  const last = path.length - 1; const k = Math.min(n, last);
  return Array.from({ length: k + 1 }, (_, i) => path[Math.round((i * last) / k)]);
}

// ---------- one day of food that adds up to the number ----------
const SNACKS = [
  { id: 'milk', g: 200, text: 'glass of milk' }, { id: 'curd', g: 150, text: 'bowl of curd' }, { id: 'banana', g: 100, text: 'banana' },
  { id: 'kalachana', g: 30, text: 'handful of roasted chana' }, { id: 'almond', g: 12, text: 'small handful of almonds' }, { id: 'peanut', g: 20, text: 'small handful of peanuts' },
];
const KEYS = ['kcal', 'protein', 'carbs', 'fat', 'fibre'];
const add = (list) => list.reduce((t, x) => { for (const k of KEYS) t[k] += x.n[k] * (x.portion ?? 1); return t; }, { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 });
const snackSets = (profile) => {
  const ok = SNACKS.filter((s) => !blockReason(s.id, profile)).map((s) => ({ ...s, n: Object.fromEntries(KEYS.map((k) => [k, (ingredients[s.id].per100[k] * s.g) / 100])) }));
  return Array.from({ length: 2 ** ok.length }, (_, m) => ok.filter((_, i) => m & (1 << i))).filter((x) => x.length >= 1 && x.length <= 4).map((list) => ({ list, n: add(list) }));
};

/** Three tested dishes with a portion for one person, plus snacks, close to the calories and protein. `seed` gives another day. */
export function dayMenu(plan, home, seed = 1) {
  const profile = { ...home.profile, lighter: false }; let h = seed * 7919 + 13; const rnd = () => { h = (h * 1664525 + 1013904223) % 4294967296; return h / 4294967296; };
  const pools = ['breakfast', 'lunch', 'dinner'].map((slot) => recipes.filter((r) => !r.mine && r.slots.includes(slot)).map((r) => ({ slot, id: r.id, s: check(r, profile) })).filter((x) => x.s.ok).map((x) => ({ slot: x.slot, id: x.id, n: nutrition(x.s) })));
  if (pools.some((p) => !p.length)) return null;
  const sets = snackSets(profile); const want = plan.macros; let top = null; const same = (a, b) => a.replace(/^j-/, '') === b.replace(/^j-/, ''); const kind = (id) => byId.get(id).kind;
  for (let i = 0; i < 500; i++) {
    const meals = pools.map((p) => ({ ...p[Math.floor(rnd() * p.length)], portion: 1 }));
    if (same(meals[0].id, meals[1].id) || same(meals[1].id, meals[2].id) || same(meals[0].id, meals[2].id)) continue;
    const base = add(meals); const grow = Math.min(2, Math.max(1, Math.round(((plan.eat * 0.84) / base.kcal) * 4) / 4)); for (const m of meals) m.portion = grow;
    const food = add(meals);
    for (const s of sets) {
      const t = add([{ n: food }, { n: s.n }]); const off = Math.abs(t.kcal - plan.eat) / plan.eat; if (off > 0.06) continue;
      const score = off * 20 + Math.max(0, 1 - t.protein / want.protein) * 30 + Math.max(0, t.fat / want.fat - 1.15) * 8 + Math.max(0, 1 - t.fibre / want.fibre) * 5 + s.list.length * 0.25 + (kind(meals[1].id) === kind(meals[2].id) ? 0.8 : 0) + rnd() * 0.6;
      if (!top || score < top.score) top = { score, meals: meals.map((m) => ({ ...m })), snacks: s.list, total: t };
    }
  }
  return top && { meals: top.meals, snacks: top.snacks, total: top.total };
}
