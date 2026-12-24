import test from 'node:test';
import assert from 'node:assert/strict';
import { recipes, library, ingredients, spices, byId, everyDish } from '../src/engine/catalog.js';
import { check, nutrition, neverUse, plate, DEFAULT_PROFILE } from '../src/engine/rules.js';
import { answer, retrieve } from '../src/engine/ask.js';
import { makePlan, swap } from '../src/engine/planner.js';
import { cookMessage } from '../src/engine/message.js';
import { questions } from './questions-1000.js';
import { fresh } from './questions-fresh.js';

const all = { ...DEFAULT_PROFILE, maxMinutes: 999, allowSoaking: true };
test('more than 1,000 dishes, each with its own id and name', () => {
  const dishes = everyDish(); assert.ok(dishes.length >= 1100, String(dishes.length));
  assert.equal(new Set(dishes.map((r) => r.id)).size, dishes.length);
  assert.equal(new Set(dishes.map((r) => r.en.toLowerCase())).size, dishes.length);
});
test('every library record is complete and reads cleanly', () => {
  for (const r of library) {
    assert.ok(r.en && r.hi && r.kind && r.cuisine && r.slots.length && r.minutes >= 10 && r.steps.length >= 2, r.id);
    for (const i of r.items) assert.ok(ingredients[i.id] && i.g > 0, `${r.id} ${i.id}`);
    for (const s of r.spices) assert.ok(spices[s.id] && s.tsp > 0, `${r.id} ${s.id}`);
    assert.doesNotMatch([r.en, r.hi, ...r.steps].join(' | '), /undefined|NaN|null|, ,|\bthe \.|  /, r.id);
    const k = nutrition(check(r, all)).kcal; assert.ok(k > 60 && k < 850, `${r.id} ${k}`);
  }
});
test('food safety: beans are soaked and boiled soft, sprouts are cooked, arbi and suran are boiled', () => {
  for (const r of library) {
    const ids = r.items.map((i) => i.id); const text = r.steps.join(' ');
    if (ids.some((i) => ['rajma', 'chole', 'kalachana', 'lobia'].includes(i))) { assert.match(r.ahead?.en ?? '', /Soak/, r.id); assert.match(text, /crushes easily/, r.id); }
    if (ids.includes('sprouts')) assert.match(text, /[Ss]team/, r.id);
    if (ids.includes('arbi') || ids.includes('suran')) assert.match(text, /boil/i, r.id);
  }
});
test('no answer breaks a food rule in any home, on 60 questions', () => {
  for (const p of [{ jain: true }, { jain: true, noGreens: true }, { noOnionGarlic: true }, { avoid: ['paneer', 'peanut'] }]) for (const [, q] of [...questions, ...fresh]) {
    const home = { people: 4, profile: { ...DEFAULT_PROFILE, ...p } }; const never = neverUse(home.profile);
    for (const c of answer(q, home).cards) { const s = check(byId.get(c.id), { ...home.profile, maxMinutes: 999, allowSoaking: true }); assert.ok(s.ok, c.id); assert.ok(!plate(s).some((i) => never.includes(i.id)), `${q} ${c.id}`); }
  }
});
test('every question finds a relevant dish, and at least 85% of dishes shown are relevant', () => {
  let shown = 0; let good = 0;
  for (const [, q, ok] of [...questions, ...fresh]) { const { ids } = retrieve(q); const g = ids.filter((id) => ok(byId.get(id))).length; assert.ok(g > 0, q); shown += ids.length; good += g; }
  assert.ok(good / shown >= 0.85, String(good / shown));
});
test('the kitchen list breaks ties, and answers are varied', () => {
  const cards = answer('high protein dinner', { people: 2, profile: DEFAULT_PROFILE, have: ['tofu'] }).cards;
  assert.equal(cards.length, 6); assert.ok(cards[0].items.some((i) => i.id === 'tofu'));
  assert.ok(new Set(answer('paneer', { people: 2, profile: DEFAULT_PROFILE }).cards.map((c) => byId.get(c.id).kind)).size >= 3);
});
test('a library dish can be planned and sent, but the automatic plan keeps to the 63 with videos', () => {
  const home = { people: 4, days: 7, goal: 'balanced', profile: DEFAULT_PROFILE }; const { days } = makePlan(home);
  assert.ok(days.flat().every((m) => recipes.includes(byId.get(m.dish))));
  const out = swap(home, days, 0, 'dinner', 'lib-poriyal-beans'); assert.ok(out.ok);
  assert.match(cookMessage(home, out.days[0], new Date(), 'hi').text, /पोरियल/);
});
test('a dish over the time limit needs a clear yes, and food rules never get that offer', () => {
  const home = { people: 4, days: 1, goal: 'balanced', profile: { ...DEFAULT_PROFILE, noOnionGarlic: true } }; const { days } = makePlan(home);
  const no = swap(home, days, 0, 'dinner', 'lib-sambar-lauki'); assert.deepEqual([no.ok, no.timeOnly], [false, true]);
  const yes = swap(home, days, 0, 'dinner', 'lib-sambar-lauki', { anyTime: true }); assert.ok(yes.ok);
  assert.match(cookMessage(home, yes.days[0], new Date()).text, /Lauki sambar/); assert.equal(cookMessage(home, yes.days[0], new Date()).missing, 0);
  const again = makePlan(home, yes.days); assert.equal(again.days[0][2].dish, 'lib-sambar-lauki');
  const blocked = swap(home, days, 0, 'dinner', 'dal-palak', { anyTime: true }); assert.deepEqual([blocked.ok, blocked.timeOnly], [false, false]);
});
