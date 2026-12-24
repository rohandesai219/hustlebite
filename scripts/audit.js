// Checks every recipe record. Run: npm run audit:catalog
import fs from 'node:fs';
import { recipes, ingredients, spices, PACKAGED_BLENDS } from '../src/engine/catalog.js';
import { check, DEFAULT_PROFILE } from '../src/engine/rules.js';
import { findIngredients } from '../src/engine/search.js';
import { SLOTS, GOALS, options, meetsGoal } from '../src/engine/planner.js';
import { chunk } from '../src/engine/search.js';

const any = { ...DEFAULT_PROFILE, maxMinutes: 999, allowSoaking: true };
const ids = new Set(recipes.map((r) => r.id));
const videos = recipes.flatMap((r) => r.videos.map((v) => v.id));
const out = { recipes: recipes.length, duplicateIds: recipes.length - ids.size, videos: new Set(videos).size, videosUsedTwice: videos.length - new Set(videos).size,
  jain: recipes.filter((r) => r.jain).length, incomplete: [], unresolved: [], jainFailures: [], stepsNameUnlisted: [], stepsNameOptional: [], blendsOnRestricted: 0 };
for (const r of recipes) {
  if (!r.en || !r.hi || !r.items.length || !r.spices.length || !r.steps.length || !r.minutes || !r.videos.length) out.incomplete.push(r.id);
  out.unresolved.push(...r.items.filter((i) => !ingredients[i.id] || !(i.g > 0)).map((i) => `${r.id}:${i.id}`), ...r.spices.filter((s) => !spices[s.id]).map((s) => `${r.id}:${s.id}`));
  if (r.jain) { const v = check(r, { ...any, jain: true }); if (!v.ok) out.jainFailures.push(`${r.id}: ${v.reason}`); if (r.spices.some((s) => PACKAGED_BLENDS.includes(s.id))) out.blendsOnRestricted++; }
  const listed = new Set([...r.items.map((i) => i.id), ...r.sides.map((s) => ({ roti: 'atta' })[s.id] ?? s.id)]);
  const named = findIngredients(r.steps.join(' ')).filter((id) => !listed.has(id));
  if (named.length) out.stepsNameUnlisted.push(`${r.id}: ${named.join(', ')}`);
  const opt = r.items.filter((i) => i.optional).map((i) => i.id);
  if (findIngredients(r.steps.join(' ')).some((id) => opt.includes(id))) out.stepsNameOptional.push(r.id);
  if (/fruit salt/i.test(r.steps.join(' ')) && !r.spices.some((s) => s.id === 'fruitsalt')) (out.leaveningNotInList ??= []).push(r.id);
}
out.eligibleQuick = {}; out.goalCoverage = {};
for (const [name, p] of Object.entries({ standard: {}, noOnionGarlic: { noOnionGarlic: true }, jain: { jain: true } })) {
  const home = { profile: { ...DEFAULT_PROFILE, ...p }, people: 4, days: 7 };
  out.eligibleQuick[name] = Object.fromEntries(SLOTS.map((s) => [s, options(home, s).length]));
  out.goalCoverage[name] = Object.fromEntries(Object.keys(GOALS).map((g) => [g, SLOTS.map((s) => options(home, s).filter((r) => meetsGoal(r, s, { ...home, goal: g })).length)]));
}
out.chunkTokensApprox = { max: Math.max(...recipes.map((r) => Math.round(chunk(r).length / 4))), total: recipes.reduce((s, r) => s + Math.round(chunk(r).length / 4), 0) };
fs.writeFileSync(new URL('../docs/audit-results.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
