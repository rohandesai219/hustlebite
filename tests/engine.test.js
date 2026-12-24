import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { recipes, byId, ingredients } from '../src/engine/catalog.js';
import { check, plate, neverUse, DEFAULT_PROFILE } from '../src/engine/rules.js';
import { makePlan, swap, shopping, SLOTS } from '../src/engine/planner.js';
import { cookMessage } from '../src/engine/message.js';
import { answer } from '../src/engine/ask.js';
import { supported } from '../src/engine/guard.js';
import { parse } from '../src/engine/search.js';

const home = (p = {}, more = {}) => ({ people: 4, days: 7, goal: 'protein', ...more, profile: { ...DEFAULT_PROFILE, ...p } });
const HOMES = [{ jain: true }, { jain: true, noGreens: true }, { noOnionGarlic: true }, { avoid: ['brinjal', 'mushroom'] }, { noOnionGarlic: true, avoid: ['paneer'] }, {}];
const date = new Date(2026, 11, 25);

test('no plan, swap or side ever contains a blocked ingredient', () => {
  for (const p of HOMES) for (let i = 0; i < 25; i++) {
    const h = home(p); const never = neverUse(h.profile);
    let { days } = makePlan(h);
    for (const slot of SLOTS) days = swap(h, days, i % 7, slot).days;
    for (const m of days.flat()) {
      if (!m.dish) continue;
      const s = check(byId.get(m.dish), h.profile);
      assert.ok(s.ok, m.dish);
      const bad = plate(s).find((x) => never.includes(x.id));
      assert.equal(bad, undefined, `${m.dish} has ${bad?.id}`);
    }
  }
});
test('every ingredient id in every recipe exists', () => { for (const r of recipes) for (const i of r.items) assert.ok(ingredients[i.id], `${r.id} ${i.id}`); });
test('all 23 Jain dishes pass the ingredient check', () => {
  const jain = recipes.filter((r) => r.jain); assert.equal(jain.length, 23);
  for (const r of jain) assert.ok(check(r, { ...DEFAULT_PROFILE, jain: true, maxMinutes: 999, allowSoaking: true }).ok, r.id);
});
test('a locked 35 minute dish does not survive a 30 minute limit', () => {
  const plan = [[{ slot: 'breakfast', dish: null }, { slot: 'lunch', dish: 'palak-paneer', locked: true }, { slot: 'dinner', dish: null }]];
  const out = makePlan(home({}, { days: 1 }), plan);
  assert.notEqual(out.days[0][1].dish, 'palak-paneer');
  assert.deepEqual(out.dropped, [{ dish: 'palak-paneer', reason: 'takes 35 minutes' }]);
});
test('asking for a blocked dish by hand is refused and the plan is unchanged', () => {
  const h = home({ noOnionGarlic: true }); const { days } = makePlan(h);
  const out = swap(h, days, 0, 'lunch', 'dal-palak');
  assert.equal(out.ok, false); assert.equal(out.days, days);
});
test('quick plans never include soaking', () => { for (const m of makePlan(home()).days.flat()) assert.equal(byId.get(m.dish).ahead, null); });
test('scaling is exact: paneer bhurji 85 g each is 425 g for five', () => {
  const a = answer('paneer bhurji for five', home());
  assert.equal(a.cards.find((c) => c.id === 'paneer-bhurji').items.find((i) => i.id === 'paneer').g, 425);
});
test('shopping list adds up to the plates in the plan', () => {
  const h = home({ jain: true }); const { days } = makePlan(h);
  const want = {}; for (const m of days.flat()) if (m.dish) for (const x of plate(check(byId.get(m.dish), h.profile))) want[x.id] = (want[x.id] ?? 0) + x.g * 4;
  const got = Object.fromEntries(shopping(h, days).flatMap(([, l]) => l.map((x) => [x.id, x.g])));
  for (const id in want) assert.ok(Math.abs(got[id] - want[id]) < 1e-6, id);
});
test('the cook message carries the full never-use list, spices and video caution in both languages', () => {
  const h = home({ jain: true }); const { days } = makePlan(h);
  for (const lang of ['en', 'hi']) {
    const { text } = cookMessage(h, days[0], date, lang);
    for (const id of neverUse(h.profile)) assert.ok(text.includes(ingredients[id][lang]), `${lang} ${id}`);
    assert.match(text, lang === 'en' ? /Spices: / : /मसाले: /); assert.match(text, lang === 'en' ? /video may use other/ : /वीडियो में सामग्री/);
  }
});
test('the message says when a meal is missing', () => assert.equal(cookMessage(home(), [{ slot: 'lunch', dish: null }], date).missing, 1));
test('questions that must not be answered are not', () => {
  const { negative } = JSON.parse(fs.readFileSync(new URL('./questions.json', import.meta.url)));
  for (const [, q, p, want] of negative) { const a = answer(q, home(p)); assert.equal(a.type, want, `${q} -> ${a.type}: ${a.text}`); assert.equal(a.cards.length, 0); }
});
test('search never returns a dish the home may not eat', () => {
  const { positive } = JSON.parse(fs.readFileSync(new URL('./questions.json', import.meta.url)));
  for (const p of HOMES) for (const [, q] of positive) for (const c of answer(q, home(p)).cards) assert.ok(check(byId.get(c.id), { ...home(p).profile, maxMinutes: 999, allowSoaking: true }).ok, `${q} ${c.id}`);
});
test('typed limits are read', () => {
  const p = parse('paneer without onion or garlic under 30 minutes for five');
  assert.deepEqual([p.avoid.sort(), p.maxMinutes, p.people, p.wants], [['garlic', 'onion'], 30, 5, ['paneer']]);
});
test('model text is rejected when the records do not support it', () => {
  const { cards } = answer('jain matar paneer', home({ jain: true })); const c = [cards[0]]; const id = [cards[0].id];
  assert.equal(supported(`${c[0].name} takes ${c[0].minutes} minutes.`, id, c, 'matar paneer'), null);
  assert.match(supported('Add a little garlic for flavour.', id, c, ''), /garlic/);
  assert.match(supported('It has 32 g protein.', id, c, ''), /32/);
  assert.match(supported('See https://x.y', id, c, ''), /link/);
  assert.match(supported('Try this', ['made-up'], c, ''), /unknown/);
});
