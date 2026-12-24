import test from 'node:test';
import assert from 'node:assert/strict';
import { byId } from '../src/engine/catalog.js';
import { check, plate, DEFAULT_PROFILE } from '../src/engine/rules.js';
import { makePlan, swap, swapChoices, kitchenMatch, SLOTS } from '../src/engine/planner.js';

const home = (have, p = {}, more = {}) => ({ people: 4, days: 7, goal: 'balanced', have, ...more, profile: { ...DEFAULT_PROFILE, ...p } });
const share = (have) => { let hit = 0; let all = 0; for (let i = 0; i < 20; i++) for (const m of makePlan(home(have)).days.flat()) { all++; if (kitchenMatch(byId.get(m.dish), home(['spinach', 'corn'])).uses.length) hit++; } return hit / all; };

test('the plan uses the kitchen list much more than a plan without one', () => {
  const [without, withList] = [share([]), share(['spinach', 'corn'])];
  console.log(`# meals using the list: ${Math.round(without * 100)}% without, ${Math.round(withList * 100)}% with`);
  assert.ok(withList > without + 0.15);
});
test('swap offers several dishes that really use the kitchen list, best first', () => {
  const h = home(['paneer', 'capsicum']); const { days } = makePlan(h); const { matches, others } = swapChoices(h, days, 0, 'lunch');
  assert.ok(matches.length >= 4, String(matches.length));
  for (const m of matches) { assert.ok(m.uses.length); const ids = plate(check(byId.get(m.id), h.profile)).map((i) => i.id); for (const u of m.uses) assert.ok(ids.includes(u)); }
  for (const o of others) assert.equal(o.uses.length, 0);
  assert.ok(!matches.some((m) => m.id === days[0][1].dish), 'current dish is not offered');
  assert.equal(matches[0].uses.length, 2);
});
test('no swap option breaks a food rule or the time limit, and every one can be chosen', () => {
  for (const p of [{ jain: true }, { noOnionGarlic: true }, { avoid: ['paneer'] }]) {
    const h = home(['paneer', 'potato', 'onion', 'rice'], p); const { days } = makePlan(h);
    for (const slot of SLOTS) { const { matches, others } = swapChoices(h, days, 2, slot); assert.ok(matches.length + others.length > 0);
      for (const x of [...matches, ...others]) { assert.ok(check(byId.get(x.id), h.profile).ok, x.id); assert.ok(swap(h, days, 2, slot, x.id).ok); } }
  }
});
test('works with an empty list, a missing list and a list nothing matches', () => {
  for (const have of [[], undefined, ['makhana']]) { const h = home(have); const { days } = makePlan(h); assert.ok(days.flat().every((m) => m.dish)); const c = swapChoices(h, days, 0, 'dinner'); assert.equal(c.matches.length, 0); assert.ok(c.others.length > 5); }
});
