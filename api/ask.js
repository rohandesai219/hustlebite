// POST /api/ask  { question, home: { people, profile } }
// Works without a key (alias search). With OPENAI_API_KEY it adds vector search for
// vague questions and lets the model write one short reply, which guard.js then checks.
import { everyDish, ingredients, CATALOG_VERSION } from '../src/engine/catalog.js';
import { DEFAULT_PROFILE } from '../src/engine/rules.js';
import { answer, gate } from '../src/engine/ask.js';
import { chunk, recognised } from '../src/engine/search.js';
import { supported } from '../src/engine/guard.js';
import { SYSTEM_PROMPT } from '../src/engine/prompt.js';

const EMBED = 'text-embedding-3-small';
const LLM = process.env.OPENAI_MODEL || 'gpt-5.4-mini';
const KEY = () => process.env.OPENAI_API_KEY;
let corpus; // recipe vectors, built once per warm instance
const hits = new Map(); // simple per-instance limit; also set a spend cap in the OpenAI dashboard

async function openai(path, body) {
  const res = await fetch(`https://api.openai.com/v1/${path}`, { method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${KEY()}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`OpenAI ${path} ${res.status}`);
  return res.json();
}
// Shorter vectors keep about 1,100 dishes small in memory. Sent in batches so one slow request can't time out the rest.
const embed = async (input) => (await openai('embeddings', { model: EMBED, input, dimensions: 256 })).data.map((d) => d.embedding);
const embedAll = async (texts) => (await Promise.all(Array.from({ length: Math.ceil(texts.length / 200) }, (_, i) => embed(texts.slice(i * 200, i * 200 + 200))))).flat();
const dishes = everyDish();

async function vectorRank(question) {
  corpus ??= embedAll(dishes.map(chunk)).catch((e) => { corpus = undefined; throw e; });
  const [docs, [q]] = await Promise.all([corpus, embed([question])]);
  return dishes.map((r, i) => ({ id: r.id, score: docs[i].reduce((s, x, j) => s + x * q[j], 0) })).sort((a, b) => b.score - a.score);
}

async function write(question, cards) {
  const records = cards.map(({ id, name, minutes, people, items, leftOut }) => ({ id, name, minutes, people, ingredients: items.map((i) => `${i.id} ${Math.round(i.g)}`), leftOut }));
  const out = await openai('chat/completions', { model: LLM, max_completion_tokens: 800,
    messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: JSON.stringify({ question, records }) }],
    response_format: { type: 'json_schema', json_schema: { name: 'reply', strict: true, schema: { type: 'object', additionalProperties: false, required: ['ids', 'reply'],
      properties: { ids: { type: 'array', items: { type: 'string' } }, reply: { type: 'string' } } } } } });
  return { ...JSON.parse(out.choices[0].message.content), usage: out.usage };
}

function cleanHome(home) {
  const p = home?.profile ?? {};
  const list = Array.isArray(p.avoid) ? p.avoid.filter((x) => typeof x === 'string').slice(0, 40) : [];
  const have = Array.isArray(home?.have) ? home.have.filter((x) => typeof x === 'string' && x in ingredients).slice(0, 60) : [];
  return { have, people: Math.min(12, Math.max(1, Math.round(+home?.people) || 2)),
    profile: { ...DEFAULT_PROFILE, jain: p.jain === true, noOnionGarlic: p.noOnionGarlic === true, noGreens: p.noGreens === true, lighter: p.lighter === true, avoid: list } };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 200) : '';
  if (!question) return res.status(400).json({ error: 'Type a question first.' });
  const ip = String(req.headers['x-forwarded-for'] ?? 'local').split(',')[0];
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 10) return res.status(429).json({ error: 'Too many questions. Try again in a minute.' });
  hits.set(ip, [...recent, now]); if (hits.size > 5000) hits.clear();

  const start = now;
  const home = cleanHome(req.body.home);
  const log = { catalog: CATALOG_VERSION, model: null, fallback: null };
  let vector = null;
  if (KEY() && !gate(question, home.profile) && !recognised(question)) {
    try { vector = await vectorRank(question); } catch (e) { log.fallback = e.message; }
  }
  const result = answer(question, home, vector);
  if (KEY() && result.type === 'match') {
    const top = result.cards.slice(0, 3); // the model sees three; the rest are shown below them
    try {
      const { ids, reply, usage } = await write(question, top);
      const problem = supported(reply, ids, top, question);
      if (problem) log.fallback = problem;
      else { result.text = reply; result.cards = [...ids.map((id) => top.find((c) => c.id === id)), ...result.cards.filter((c) => !ids.includes(c.id))]; log.model = LLM; }
      log.tokens = [usage?.prompt_tokens, usage?.completion_tokens];
    } catch (e) { log.fallback = e.message; }
  }
  // No question text and no household rules in the log.
  console.log(JSON.stringify({ ...log, type: result.type, route: result.route, ids: result.cards.map((c) => c.id), ms: Date.now() - start }));
  res.status(200).json({ type: result.type, route: result.route, text: result.text, limits: result.limits, total: result.total, cards: result.cards });
}
