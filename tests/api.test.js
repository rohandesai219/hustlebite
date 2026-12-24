import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/ask.js';
// OpenAI is replaced by a stand-in here. No test in this file calls a real model.
const call = async (body, ip = 'a') => { const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } }; await handler({ method: 'POST', body, headers: { 'x-forwarded-for': ip } }, res); return res; };
const log = console.log; test.before(() => { console.log = () => {}; }); test.after(() => { console.log = log; });
const fake = (reply, ids) => { process.env.OPENAI_API_KEY = 'test'; globalThis.fetch = async (url, o) => ({ ok: true, json: async () => {
  const b = JSON.parse(o.body);
  if (String(url).endsWith('embeddings')) return { data: (Array.isArray(b.input) ? b.input : [b.input]).map((t) => ({ embedding: [/lacy net/.test(t) || /nostalgia/.test(t) ? 1 : 0] })) };
  const { records } = JSON.parse(b.messages[1].content);
  return { choices: [{ message: { content: JSON.stringify({ ids: ids ?? [records[0].id], reply: reply(records[0]) }) } }], usage: {} }; } }); };

test('works with no key', async () => { delete process.env.OPENAI_API_KEY; const r = await call({ question: 'palak paneer' }); assert.equal(r.code, 200); assert.equal(r.body.type, 'match'); });
test('uses good model text', async () => { fake((c) => `Try ${c.name}, ready in ${c.minutes} minutes.`); const r = await call({ question: 'palak paneer' }); assert.match(r.body.text, /ready in/); });
test('throws away invented model text', async () => { fake(() => 'Add 2 cloves of garlic'); const r = await call({ question: 'jain palak paneer' }); assert.doesNotMatch(r.body.text, /garlic/); });
test('vague question goes to vector search', async () => { fake((c) => `Try ${c.name}.`); const r = await call({ question: 'monsoon nostalgia' }); assert.equal(r.body.route, 'vector'); assert.ok(r.body.cards.some((c) => c.id === 'ragi-dosa')); });
test('falls back when the model is down', async () => { globalThis.fetch = async () => { throw new Error('down'); }; const r = await call({ question: 'palak paneer' }); assert.equal(r.body.type, 'match'); });
test('limits and bad input', async () => { delete process.env.OPENAI_API_KEY; assert.equal((await call({})).code, 400); let r; for (let i = 0; i < 11; i++) r = await call({ question: 'poha' }, 'b'); assert.equal(r.code, 429); });
