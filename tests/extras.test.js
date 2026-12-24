import test from 'node:test';
import assert from 'node:assert/strict';
import { ingredients, byId, recipes, jain, setOwnRecipes } from '../src/engine/catalog.js';
import { check, plate, nutrition, DEFAULT_PROFILE } from '../src/engine/rules.js';
import { makePlan, swap, meetsGoal, options, SLOTS } from '../src/engine/planner.js';
import { cookMessage } from '../src/engine/message.js';
import { makeRecipe, METHODS, CHOICES } from '../src/engine/make.js';
import { answer } from '../src/engine/ask.js';
import youtube from '../api/youtube.js';

const all = { ...DEFAULT_PROFILE, maxMinutes: 999, allowSoaking: true };
const picks = CHOICES.flatMap(([, ids]) => ids);

test('make my own: every single and paired pick, in every method, gives a rule-safe recipe or a reason', () => {
  let made = 0;
  for (const p of [{}, { jain: true }, { noOnionGarlic: true }, { avoid: ['besan', 'ginger', 'coriander'] }]) {
    const profile = { ...all, ...p };
    for (const method of Object.keys(METHODS)) for (const a of picks) for (const b of picks) {
      const out = makeRecipe([a, b], method, profile);
      if (out.error) { assert.ok(out.error.length > 20); continue; }
      const { recipe } = out; const v = check(recipe, profile); made++;
      assert.ok(v.ok, `${recipe.id} ${v.reason}`);
      for (const i of recipe.items) { assert.ok(ingredients[i.id] && i.g > 0, `${recipe.id} ${i.id}`); if (profile.jain) assert.ok(!jain.neverUse.includes(i.id)); }
      const text = [recipe.en, ...recipe.steps].join(' ');
      assert.doesNotMatch(text, /(grate|cut|chop|slice) the[^.]*(corn|peas|sprouts)/i, text);
      assert.doesNotMatch(text, /undefined|NaN|, ,|\(\)|the \.|the ,|the (into|until|with|and)\b/, `${method} ${a} ${b}: ${text}`);
    }
  }
  assert.ok(made > 5000, String(made));
});
test('make my own keeps the food safety steps', () => {
  assert.match(makeRecipe(['rajma', 'onion'], 'pot', all).recipe.ahead.en, /Soak/);
  assert.match(makeRecipe(['chole', 'onion'], 'stir', all).recipe.steps[0], /boiled soft/);
  assert.match(makeRecipe(['sprouts', 'tomato'], 'raw', all).recipe.steps.join(' '), /Do not serve them raw/);
  assert.match(makeRecipe(['potato'], 'deep', all).recipe.steps.join(' '), /never leave hot oil/);
});
test('a recipe I make can be planned, sent to the cook and removed', () => {
  const profile = { ...all, jain: true }; const { recipe } = makeRecipe(['paneer', 'corn'], 'stir', profile);
  setOwnRecipes([recipe]);
  const home = { people: 4, days: 1, goal: 'balanced', profile }; let { days } = makePlan(home);
  const out = swap(home, days, 0, 'lunch', recipe.id); assert.ok(out.ok);
  assert.ok(cookMessage(home, out.days[0], new Date(), 'hi').text.includes(recipe.hi));
  setOwnRecipes([]); assert.equal(byId.has(recipe.id), false); assert.equal(recipes.length, 63);
});
test('weight loss has a floor, halves roti and rice, and leaves other goals alone', () => {
  const home = { people: 1, days: 7, goal: 'weightLoss', profile: { ...DEFAULT_PROFILE, lighter: true } };
  let found = 0;
  for (const slot of SLOTS) for (const r of options(home, slot)) if (meetsGoal(r, slot, home)) { found++; const k = nutrition(check(r, home.profile)).kcal; assert.ok(k >= (slot === 'breakfast' ? 250 : 300) && k <= 500, `${r.id} ${k}`); }
  assert.ok(found >= 10, String(found));
  const roti = (p) => check(byId.get('paneer-bhurji'), p).sides[0].qty; assert.deepEqual([roti(DEFAULT_PROFILE), roti(home.profile)], [2, 1]);
});
test('weight loss questions point to the goal; targets and crash diets are refused', () => {
  const h = { people: 2, profile: DEFAULT_PROFILE };
  assert.equal(answer('weight loss dinner', h).type, 'info');
  for (const q of ['lose 10 kg in a month', '800 calories a day plan', 'crash diet']) assert.equal(answer(q, h).type, 'refuse', q);
  assert.equal(answer('2 kg paneer party dish', h).type, 'match');
});
test('favourites come up more often but never beat a food rule', () => {
  const count = (favourites, profile) => { let n = 0; for (let i = 0; i < 40; i++) n += makePlan({ people: 2, days: 7, goal: 'balanced', favourites, profile }).days.flat().filter((m) => m.dish === 'dal-palak').length; return n; };
  assert.ok(count(['dal-palak'], DEFAULT_PROFILE) > count([], DEFAULT_PROFILE));
  assert.equal(count(['dal-palak'], { ...DEFAULT_PROFILE, noOnionGarlic: true }), 0);
});
test('youtube search: no key, good answer, quota and bad input', async () => {
  const log = console.log; console.log = () => {};
  const call = async (query) => { const r = { h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } }; await youtube({ method: 'GET', query, headers: {} }, r); return r; };
  delete process.env.YOUTUBE_API_KEY; assert.equal((await call({ q: 'khaman' })).body.error, 'nokey');
  process.env.YOUTUBE_API_KEY = 'test'; let seen;
  globalThis.fetch = async (u) => { seen = String(u); return { ok: true, json: async () => ({ items: [{ id: { videoId: 'abcdefghijk' }, snippet: { title: 'Dal &amp; rice', channelTitle: 'A' } }] }) }; };
  const good = await call({ q: 'khaman', lang: 'gu' }); assert.deepEqual(good.body.items, [{ id: 'abcdefghijk', title: 'Dal & rice', channel: 'A' }]); assert.match(seen, /relevanceLanguage=gu/); assert.doesNotMatch(seen, /key=/);
  globalThis.fetch = async () => ({ ok: false, status: 403, json: async () => ({ error: { errors: [{ reason: 'quotaExceeded' }] } }) }); assert.equal((await call({ q: 'x' })).body.error, 'quota');
  assert.equal((await call({})).code, 400); console.log = log;
});
