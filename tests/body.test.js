import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVITY, bmi, bmr, bodyPlan, dayMenu, intake, kgAt, problems, tdee, timeline } from '../src/engine/body.js';
import { DEFAULT_PROFILE } from '../src/engine/rules.js';
import { byId } from '../src/engine/catalog.js';
const me = { sex: 'female', age: 32, cm: 160, kg: 72, activity: 'light', goal: 'lose', target: 60, pace: 'steady', condition: false };
const near = (a, b, d = 0.01) => assert.ok(Math.abs(a - b) <= d, `${a} vs ${b}`);

test('BMR and TDEE match the formula worked by hand', () => {
  near(bmr(me), 1399); near(tdee(me), 1923.625); near(bmr({ sex: 'male', age: 38, cm: 172, kg: 85 }), 1740); near(bmi(72, 160), 28.125);
});
test('under 18 or a health condition: no numbers at all', () => {
  for (const x of [{ age: 17 }, { age: 12, goal: 'gain' }, { condition: true }]) assert.deepEqual(Object.keys(bodyPlan({ ...me, ...x })), ['stop']);
});
test('unsafe or impossible targets are refused with a reason', () => {
  for (const [x, k] of [[{ target: 40 }, 'target'], [{ target: 80 }, 'target'], [{ kg: 46 }, 'goal'], [{ goal: 'gain', target: 90 }, 'goal'], [{ goal: 'gain', kg: 50, target: 70 }, 'target'], [{ kg: 5 }, 'kg'], [{ cm: 5.3 }, 'cm'], [{ age: NaN }, 'age'], [{ sex: null }, 'sex'], [{ target: NaN }, 'target']]) assert.ok(problems({ ...me, ...x })?.[k], JSON.stringify(x));
  assert.equal(problems(me), null); assert.equal(problems({ ...me, goal: 'maintain', target: NaN }), null);
});
test('for thousands of adults: never below the floor, never over the cap, never faster than about 0.5 kg a week, and the timeline is honest', () => {
  let seen = 0;
  for (const sex of ['male', 'female']) for (const age of [18, 30, 45, 60, 79]) for (const cm of [145, 160, 175, 190]) for (const b of [19, 22, 25, 30, 38, 48]) for (const activity of Object.keys(ACTIVITY)) for (const pace of ['gentle', 'steady']) for (const goal of ['lose', 'gain', 'maintain']) {
    const kg = kgAt(b, cm); const p = { sex, age, cm, kg, activity, pace, goal, condition: false, target: goal === 'lose' ? Math.max(Math.ceil(kgAt(18.5, cm)), Math.round(kg * 0.85)) : Math.floor(kgAt(24.9, cm)) };
    const r = bodyPlan(p); if (r.stop) continue; seen++;
    if (goal === 'lose') { const low = sex === 'male' ? 1500 : 1200; assert.ok(r.eat >= Math.min(low, r.need) - 10); assert.ok(r.need - r.eat <= 510); if (r.rate) assert.ok(r.rate <= 0.5, `${r.rate}`);
      if (r.best?.weeks) { const naive = ((kg - p.target) * 7700) / (intake(r.p).gap * 7); assert.ok(r.best.weeks >= naive - 1, 'quicker than the simple sum'); if (r.slow.weeks) assert.ok(r.slow.weeks >= r.best.weeks); } }
    const m = r.macros; near((m.protein * 4 + m.carbs * 4 + m.fat * 9) / r.eat, 1, 0.05); assert.ok((m.protein * 4) / r.eat <= 0.28);
  }
  assert.ok(seen > 1500, `${seen}`);
});
test('a healthy weight gets only the gentle pace', () => { const r = bodyPlan({ ...me, kg: 58, target: 52 }); assert.equal(r.p.pace, 'gentle'); assert.ok(r.onlyGentle); });
test('weight that would level off early says so instead of giving a date', () => { const r = bodyPlan({ ...me, age: 60, cm: 150, kg: 60, target: 50, activity: 'sedentary' }); assert.equal(r.best.weeks, null); assert.ok(r.best.stuck > 50 && r.best.stuck < 60); assert.equal(timeline(r.p).weeks, null); });
test('the day of food lands within 6% of the calories and reaches most of the protein', () => {
  for (const x of [{}, { sex: 'male', kg: 95, cm: 178, target: 80 }, { goal: 'maintain' }, { goal: 'gain', kg: 48, target: 56 }, { sex: 'male', activity: 'high', goal: 'maintain', kg: 90, cm: 185 }]) for (const seed of [1, 2, 3]) {
    const r = bodyPlan({ ...me, ...x }); const d = dayMenu(r, { profile: DEFAULT_PROFILE }, seed); assert.ok(d); assert.ok(Math.abs(d.total.kcal - r.eat) / r.eat <= 0.06); assert.ok(d.total.protein >= r.macros.protein * 0.9);
    assert.equal(new Set(d.meals.map((m) => m.id)).size, 3); for (const m of d.meals) assert.ok(byId.get(m.id).slots.includes(m.slot));
  }
  const jain = dayMenu(bodyPlan(me), { profile: { ...DEFAULT_PROFILE, jain: true } }); for (const m of jain.meals) assert.ok(!byId.get(m.id).items.some((i) => !i.optional && ['onion', 'garlic', 'potato'].includes(i.id)));
});
