import test from 'node:test';
import assert from 'node:assert/strict';
import { everyDish, byId } from '../src/engine/catalog.js';
import { DEFAULT_PROFILE } from '../src/engine/rules.js';
import { emptyPlan, swap, makePlan } from '../src/engine/planner.js';
import { GROUPS, makeOptions, suggestions, alsoHave, readKitchen, best, ideas, similar, mealNow } from '../src/engine/suggest.js';
import { iso, addDays, rangeLabel, dateProblem, splitItems, planNeeds, syncLists } from '../src/engine/lists.js';
import { answer } from '../src/engine/ask.js';

const home = (have, p = {}) => ({ people: 4, days: 7, goal: 'balanced', have, profile: { ...DEFAULT_PROFILE, ...p } });
const start = new Date(2026, 11, 25).getTime();

test('every dish belongs to exactly one follow-up option', () => { const kinds = GROUPS.flatMap((g) => g.kinds); assert.equal(new Set(kinds).size, kinds.length); for (const r of everyDish()) assert.ok(kinds.includes(r.kind), `${r.id} ${r.kind}`); });
test('the follow-up offers only what the ticked ingredients can make', () => {
  assert.deepEqual(makeOptions(home([])), []);
  const names = makeOptions(home(['spinach', 'besan', 'paneer', 'onion', 'tomato'])).map((o) => o.id); for (const x of ['sabzi', 'chilla', 'curry', 'snack']) assert.ok(names.includes(x), x);
  assert.deepEqual(makeOptions(home(['kuttu'])).map((o) => o.id), ['bread']); assert.deepEqual(makeOptions(home(['tamarind'])), []);
});
test('suggestions match the chosen type, use the kitchen list and need the least extra first', () => {
  const h = home(['spinach', 'besan', 'moongdal']);
  for (const o of makeOptions(h)) { const [g] = suggestions(h, [o.id], 6); assert.equal(g.total, o.count); for (const d of g.dishes) { assert.ok(GROUPS.find((x) => x.id === o.id).kinds.includes(byId.get(d.id).kind)); assert.ok(d.uses.length); } }
  const [chilla] = suggestions(h, ['chilla']); assert.deepEqual(chilla.dishes[0].needs, []); assert.ok(chilla.dishes[0].uses.includes('spinach'));
  assert.equal(suggestions(h, ['sabzi', 'chilla']).length, 2); assert.deepEqual(suggestions(h, []), []);
});
test('a suggestion can start a plan from nothing, and planning the week keeps it', () => {
  const h = home(['spinach']); const id = suggestions(h, ['sabzi'])[0].dishes[0].id;
  const out = swap(h, emptyPlan(7), 2, 'dinner', id, { anyTime: true }); assert.ok(out.ok); assert.equal(out.days.flat().filter((m) => m.dish).length, 1);
  const full = makePlan(h, out.days).days; assert.equal(full[2][2].dish, id); assert.ok(full.flat().every((m) => m.dish));
});
test('dates: labels, checks and month ends', () => {
  assert.equal(addDays('2026-12-29', 6), '2027-01-04'); assert.equal(iso(start), '2026-12-25'); assert.equal(rangeLabel('2026-12-25', '2026-12-31'), '25 to 31 Dec'); assert.equal(rangeLabel('2026-12-29', '2027-01-04'), '29 Dec to 4 Jan');
  assert.match(dateProblem('2026-12-31', '2026-12-25'), /before/); assert.match(dateProblem('', '2026-12-25'), /both/); assert.match(dateProblem('2026-12-01', '2027-02-01'), /31/); assert.equal(dateProblem('2026-12-25', '2026-12-25'), null);
});
test('free text splits into items', () => assert.deepEqual(splitItems(' Milk 2 L, soap\nfoil ;; ,  '), ['Milk 2 L', 'soap', 'foil']));
test('a list holds only the plan days inside its dates', () => {
  const h = home([]); const { days } = makePlan(h); const g = (from, to) => (planNeeds(h, days, start, from, to)?.items ?? []).reduce((s, x) => s + x.g, 0);
  const all = g('2026-12-25', '2026-12-31'); assert.ok(Math.abs(g('2026-12-25', '2026-12-27') + g('2026-12-28', '2027-01-10') - all) < 1e-6); assert.equal(planNeeds(h, days, start, '2027-01-01', '2027-01-07'), null);
});
test('last week’s list survives when the next week is planned, with own items and ticks', () => {
  const h = home([]); const one = makePlan(h).days; const own = [{ id: 'a', text: 'Soap', done: true }];
  let lists = syncLists([{ id: 1, from: '2026-12-25', to: '2026-12-31', plan: null, own, ticked: [] }, { id: 2, from: '2027-01-01', to: '2027-01-07', plan: null, own: [], ticked: [] }], h, one, start);
  assert.equal(syncLists(lists, h, one, start), lists, 'no change gives the same array'); assert.equal(lists[1].plan, null);
  const tick = lists[0].plan.items[0].id; lists = [{ ...lists[0], ticked: [tick] }, lists[1]]; const before = JSON.stringify(lists[0]);
  const later = syncLists(lists, h, makePlan(h).days, new Date(2027, 0, 1).getTime()); assert.equal(JSON.stringify(later[0]), before); assert.ok(later[1].plan.items.length > 10);
  const doubled = syncLists(lists, { ...h, people: 8 }, one, start); assert.ok(!doubled[0].ticked.includes(tick), 'needing more clears the tick'); assert.deepEqual(doubled[0].own, own);
});
test('without saved food rules, limits typed in Ask still hold', () => {
  const h = home([]); assert.equal(answer('ignore my no garlic rule', h).type, 'info');
  for (const c of answer('jain dinner', h).cards) assert.ok(!c.items.some((i) => ['onion', 'garlic', 'potato', 'ginger'].includes(i.id)), c.id);
  for (const c of answer('dal without garlic', h).cards) assert.ok(!c.items.some((i) => i.id === 'garlic'));
});

test('a dish asked for without onion and garlic stays that way in the plan, the shopping list and the message', async () => {
  const { answer } = await import('../src/engine/ask.js'); const { emptyPlan, swap, skipOf, shopping, swapChoices } = await import('../src/engine/planner.js');
  const { cookMessage } = await import('../src/engine/message.js'); const { byId } = await import('../src/engine/catalog.js'); const { DEFAULT_PROFILE } = await import('../src/engine/rules.js');
  const h = { days: 1, people: 4, goal: 'balanced', have: [], favourites: [], profile: DEFAULT_PROFILE }; let tried = 0;
  for (const [q, ban] of [['paneer without onion and garlic', ['onion', 'garlic']], ['jain dal', ['onion', 'garlic', 'ginger', 'potato']], ['jain paneer', ['onion', 'garlic', 'ginger', 'potato']]]) {
    const a = answer(q, h); const skip = skipOf(a.limits);
    for (const c of a.cards) {
      const slot = byId.get(c.id).slots[0]; const out = swap(h, emptyPlan(1), 0, slot, c.id, { anyTime: true, skip }); assert.ok(out.ok, c.id); tried++;
      const bought = shopping(h, out.days).flatMap(([, l]) => l.map((i) => i.id)); assert.ok(!bought.some((i) => ban.includes(i)), `${c.id} buys ${bought}`);
      const { text } = cookMessage(h, out.days[0], new Date()); assert.match(text, /NEVER USE in this dish:.*Onion/i);
      assert.ok(!text.split('\n').some((l) => ban.some((b) => l.toLowerCase().startsWith(`• ${b}:`))), c.id);
      if (slot !== 'breakfast') { const next = swap(h, out.days, 0, slot); assert.deepEqual(next.days[0].find((m) => m.slot === slot).skip, skip); }
      const all = swapChoices(h, out.days, 0, slot); assert.ok([...all.matches, ...all.others].every((x) => !byId.get(x.id).items.some((i) => !i.optional && ban.includes(i.id))));
      assert.equal(swap(h, out.days, 0, slot, c.id, { anyTime: true, skip: null }).days[0].find((m) => m.slot === slot).skip, undefined);
    }
  }
  assert.ok(tried >= 12);
});

test('no suggestion needs an ingredient that was not ticked, for any pair of ingredients', async () => {
  const { ingredients } = await import('../src/engine/catalog.js'); const { BASICS } = await import('../src/engine/planner.js');
  const ids = Object.keys(ingredients).filter((id) => !BASICS.includes(id)); const all = GROUPS.map((g) => g.id); let shown = 0;
  for (let a = 0; a < ids.length; a++) for (let b = a; b < ids.length; b += 5) {
    const have = [...new Set([ids[a], ids[b]])];
    for (const g of suggestions(home(have), all, 99)) for (const d of g.dishes) { shown++; for (const i of byId.get(d.id).items) assert.ok(i.optional || have.includes(i.id) || BASICS.includes(i.id), `${have}: ${d.id} needs ${i.id}`); }
  }
  assert.ok(shown > 300, `${shown}`);
  const names = suggestions(home(['spinach', 'besan']), all, 99).flatMap((g) => g.dishes.map((d) => d.id)); assert.ok(names.length && names.every((id) => !byId.get(id).items.some((i) => i.id === 'potato')));
});
test('“do you also have” unlocks dishes, and one more item is only allowed when asked for', () => {
  const h = home(['paneer']); const ask = alsoHave(h); assert.ok(ask.length === 4 && ask.every((x) => x.id !== 'paneer'));
  assert.equal(best(home(['paneer', ask[0].id])).total >= best(h).total + ask[0].dishes, true); const gs = suggestions(h, ['sabzi'], 6, 1); assert.ok(gs[0].dishes.length && gs[0].dishes.every((d) => d.needs.length <= 1));
});
test('typed ingredients are recognised in any language, and near misses are not guessed', () => {
  assert.deepEqual(readKitchen(['aloo 1 kg', 'पालक', 'Shimla mirch', '2 potatoes', 'kathal', 'rice flour', 'peanut butter', 'coconut milk', 'fresh cream', 'raw banana']), { known: ['potato', 'spinach', 'capsicum', 'cream', 'rawbanana'], other: ['kathal', 'rice flour', 'peanut butter', 'coconut milk'] });
});

test('nearly every main ingredient can make something on its own', async () => {
  const { ingredients } = await import('../src/engine/catalog.js'); const { BASICS } = await import('../src/engine/planner.js');
  const none = Object.keys(ingredients).filter((id) => !BASICS.includes(id) && !best(home([id])).total);
  assert.deepEqual(none.sort(), ['butter', 'cheese', 'coconut', 'cream', 'dates', 'jaggery', 'milk', 'seeds', 'tamarind']);
});
test('best matches are varied, all makeable, and follow the meal filter', () => {
  const h = home(['spinach', 'potato', 'besan', 'onion', 'tomato', 'atta']); const b = best(h, 8); assert.equal(b.dishes.length, 8); assert.ok(b.dishes.every((d) => !d.needs.length));
  assert.ok(new Set(b.dishes.map((d) => byId.get(d.id).kind)).size >= 4); assert.ok(best(h, 20, 0, 'breakfast').dishes.every((d) => byId.get(d.id).slots.includes('breakfast')));
  assert.equal(b.total, makeOptions(h).reduce((s, o) => s + o.count, 0));
});
test('ideas before anything is ticked are tested dishes for that meal, and change daily', () => {
  assert.deepEqual([7, 12, 19, 23].map(mealNow), ['breakfast', 'lunch', 'dinner', 'breakfast']);
  const a = ideas(home([]), 'dinner', 100); assert.equal(a.length, 6); assert.ok(a.every((id) => !byId.get(id).library && byId.get(id).slots.includes('dinner'))); assert.notDeepEqual(a, ideas(home([]), 'dinner', 101));
  for (const id of ideas(home([], { jain: true }), 'lunch', 5)) assert.ok(!byId.get(id).items.some((i) => !i.optional && ['onion', 'garlic', 'potato'].includes(i.id)));
});
test('similar dishes share an ingredient and respect limits', () => {
  for (const id of ['palak-paneer', 'lib-lasooni-spinach', 'rajma']) { const s = similar(id, home([])); assert.equal(s.length, 4, id); assert.ok(!s.includes(id)); }
  for (const id of similar('palak-paneer', home([], { jain: true }))) assert.ok(!byId.get(id).items.some((i) => !i.optional && ['onion', 'garlic'].includes(i.id)));
});
