// First: npm i --no-save @clay-design-system/embeddings@0.24.1  (runs all-MiniLM-L6-v2 locally, about 23 MB)
// Compares five ways of finding a dish on the same labelled questions. Run: npm run eval
import fs from 'node:fs';
import { loadEmbedder, MODEL_ID } from '@clay-design-system/embeddings';
import { recipes, byId } from '../src/engine/catalog.js';
import { DEFAULT_PROFILE } from '../src/engine/rules.js';
import { literalRank, aliasRank, fuse, chunk, parse, narrow, eligible, recognised } from '../src/engine/search.js';

const { positive } = JSON.parse(fs.readFileSync(new URL('../tests/questions.json', import.meta.url)));
const model = await loadEmbedder();
const vectors = [];
for (const r of recipes) vectors.push({ id: r.id, v: await model.embed(chunk(r)) });
const vectorRank = async (q) => {
  const v = await model.embed(q);
  return vectors.map((r) => ({ id: r.id, score: r.v.reduce((s, x, i) => s + x * v[i], 0) })).sort((a, b) => b.score - a.score);
};
const arms = { literal: async (q) => literalRank(q), alias: async (q) => aliasRank(q), vector: vectorRank,
  hybrid: async (q) => fuse(aliasRank(q).slice(0, 10), (await vectorRank(q)).slice(0, 10)),
  // Added after seeing the first four results, on the same questions, so treat its score as a hypothesis.
  routed: async (q) => (recognised(q) ? aliasRank(q) : vectorRank(q)) };
const out = { model: MODEL_ID, questions: positive.length, arms: {}, misses: {} };
for (const [name, arm] of Object.entries(arms)) {
  const byType = {}; const misses = []; const ms = []; let hits1 = 0;
  for (const [type, q, want] of positive) {
    const t = performance.now();
    const top = eligible(await arm(q), narrow(DEFAULT_PROFILE, parse(q)), byId).slice(0, 5).map((x) => x.id);
    ms.push(performance.now() - t);
    const recall = want.filter((id) => top.includes(id)).length / want.length;
    (byType[type] ??= []).push(recall); if (want.includes(top[0])) hits1++;
    if (recall < 1) misses.push({ q, recall: +recall.toFixed(2), want, top });
  }
  const mean = (a) => +(100 * a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
  ms.sort((a, b) => a - b);
  out.arms[name] = { recallAt5: mean(Object.values(byType).flat()), firstResultRight: +(100 * hits1 / positive.length).toFixed(1),
    ...Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, mean(v)])), p95ms: +ms[Math.floor(ms.length * 0.95)].toFixed(1) };
  out.misses[name] = misses;
}
fs.writeFileSync(new URL('../docs/eval-results.json', import.meta.url), JSON.stringify(out, null, 1));
console.table(out.arms);
console.log(JSON.stringify(out.misses.alias, null, 0)); console.log(JSON.stringify(out.misses.hybrid, null, 0));
