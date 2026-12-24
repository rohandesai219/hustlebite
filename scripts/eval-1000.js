// Precision@5 on the full 1,100+ catalog. First: npm i --no-save @clay-design-system/embeddings@0.24.1
import fs from 'node:fs';
import { loadEmbedder, MODEL_ID } from '@clay-design-system/embeddings';
import { everyDish, byId } from '../src/engine/catalog.js';
import { DEFAULT_PROFILE } from '../src/engine/rules.js';
import { literalRank, aliasRank, fuse, chunk, parse, narrow, eligible, recognised } from '../src/engine/search.js';
import { retrieve } from '../src/engine/ask.js';
import { questions } from '../tests/questions-1000.js';
import { fresh } from '../tests/questions-fresh.js';
const model = await loadEmbedder(); const all = everyDish(); const vecs = [];
for (const r of all) vecs.push({ id: r.id, v: await model.embed(chunk(r)) });
const vector = async (q) => { const v = await model.embed(q); return vecs.map((r) => ({ id: r.id, score: r.v.reduce((s, x, i) => s + x * v[i], 0) })).sort((a, b) => b.score - a.score).slice(0, 60); };
const arms = { literal: async (q) => literalRank(q), alias: async (q) => aliasRank(q), vector, routed: async (q) => (recognised(q) ? aliasRank(q) : vector(q)), hybrid: async (q) => fuse(aliasRank(q).slice(0, 40), await vector(q)) };
const report = { model: MODEL_ID, dishes: all.length, sets: {} };
for (const [set, list] of [['frozen40', questions], ['fresh20', fresh]]) {
const out = { arms: {}, weak: {} };
for (const [n, arm] of Object.entries(arms)) {
  const t = {}; out.weak[n] = [];
  for (const [type, q, ok] of list) {
    const asked = parse(q); const top = eligible(await arm(q), narrow(DEFAULT_PROFILE, asked), byId).filter((x) => !asked.slot || byId.get(x.id).slots.includes(asked.slot)).slice(0, 5).map((x) => x.id);
    const p = top.filter((id) => ok(byId.get(id))).length / 5; (t[type] ??= []).push(p);
    if (p < 0.8) out.weak[n].push([q, p, top.map((id) => byId.get(id).en).join('; ')]);
  }
  const mean = (a) => +(100 * a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
  out.arms[n] = { precisionAt5: mean(Object.values(t).flat()), ...Object.fromEntries(Object.entries(t).map(([k, v]) => [k, mean(v)])) };
}
// What a person actually sees: up to six cards after the score cut-off.
let shown = 0; let good = 0; let answered = 0; const misses = [];
for (const [, q, ok] of list) { const { ids } = retrieve(q, DEFAULT_PROFILE, recognised(q) ? null : await vector(q)); const g = ids.filter((id) => ok(byId.get(id))).length; shown += ids.length; good += g; if (g) answered++; if (g < ids.length || !g) misses.push(`${q} ${g}/${ids.length}: ${ids.filter((id) => !ok(byId.get(id))).map((id) => byId.get(id).en).join('; ')}`); }
out.app = { questionsWithAGoodDish: `${answered}/${list.length}`, shownThatFit: +(100 * good / shown).toFixed(1), averageShown: +(shown / list.length).toFixed(1) };
report.sets[set] = out; console.log(set); console.table(out.arms); console.log(out.app); misses.forEach((m) => console.log('  ', m));
}
fs.writeFileSync(new URL('../docs/eval-1000-results.json', import.meta.url), JSON.stringify(report, null, 1));
