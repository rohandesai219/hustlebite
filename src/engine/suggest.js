import { everyDish, byId, recipes } from './catalog.js';
import { check } from './rules.js';
import { kitchenMatch, meetsGoal, BASICS } from './planner.js';
import { vary, exactIngredient } from './search.js';

/** The follow-up question: "What would you like to make with them?" Every dish type belongs to one group. */
export const GROUPS = [
  { id: 'sabzi', name: 'Sabzi', kinds: ['sabzi'] },
  { id: 'bread', name: 'Roti and paratha', kinds: ['roti', 'paratha'] },
  { id: 'chilla', name: 'Chilla and dosa', kinds: ['chilla', 'dosa'] },
  { id: 'curry', name: 'Curry', kinds: ['gravy', 'kofta'] },
  { id: 'dal', name: 'Dal and kadhi', kinds: ['dal', 'sambar', 'rasam', 'kadhi'] },
  { id: 'rice', name: 'Rice and khichdi', kinds: ['rice', 'pulao', 'khichdi'] },
  { id: 'breakfast', name: 'Poha, upma and idli', kinds: ['poha', 'upma', 'idli', 'porridge'] },
  { id: 'snack', name: 'Snacks', kinds: ['tikki', 'pakora', 'bites', 'muthia', 'dhokla', 'fasting'] },
  { id: 'light', name: 'Salad, raita and soup', kinds: ['salad', 'raita', 'soup'] },
  { id: 'quick', name: 'Sandwich, wrap and pasta', kinds: ['sandwich', 'wrap', 'pasta', 'noodles'] },
];
const groupOf = new Map(GROUPS.flatMap((g) => g.kinds.map((k) => [k, g.id])));

/** Meal filter: breakfast, or lunch and dinner together, since the same dishes suit both. */
const fits = (r, meal) => !meal || r.slots.includes(meal === 'main' ? 'dinner' : meal);

/**
 * Dishes that cook with something from the kitchen list, best first, sorted into groups.
 * `extra` is how many unticked main ingredients a dish may need. At 0, every main ingredient was ticked.
 */
function matches(home, extra = 0, meal = null) {
  const found = new Map(GROUPS.map((g) => [g.id, []]));
  if (!home.have?.length) return found;
  for (const r of everyDish()) {
    if (!check(r, home.profile, { ignoreTime: true }).ok) continue;
    if (!fits(r, meal)) continue;
    // Roti or rice on the side doesn't count as cooking with atta or rice.
    const uses = home.have.filter((id) => r.items.some((i) => i.id === id));
    if (!uses.length) continue;
    const { needs } = kitchenMatch(r, home);
    if (needs.length > extra) continue;
    const optional = r.items.filter((i) => i.optional && !home.have.includes(i.id) && !BASICS.includes(i.id)).map((i) => i.id);
    const score = uses.length * 3 - needs.length * 4 + (r.library ? 0 : 0.4) + (home.favourites?.includes(r.id) ? 1 : 0);
    found.get(groupOf.get(r.kind)).push({ id: r.id, uses, needs, optional, score });
  }
  for (const list of found.values()) list.sort((a, b) => a.needs.length - b.needs.length || b.score - a.score || byId.get(a.id).minutes - byId.get(b.id).minutes || (a.id < b.id ? -1 : 1));
  return found;
}

/** Only the groups that can really be made from what was ticked, with how many dishes each has. */
export function makeOptions(home, extra = 0, meal = null) {
  const found = matches(home, extra, meal);
  return GROUPS.map((g) => ({ id: g.id, name: g.name, count: found.get(g.id).length })).filter((g) => g.count);
}

/** "Do you also have…?": the unticked ingredients that would each unlock the most dishes on their own. */
export function alsoHave(home, chosen = [], n = 4, meal = null) {
  const count = new Map();
  for (const [g, list] of matches(home, 1, meal)) if (!chosen.length || chosen.includes(g)) for (const { needs } of list) if (needs.length) count.set(needs[0], (count.get(needs[0]) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([id, dishes]) => ({ id, dishes }));
}

/** Suggestions for the chosen groups. `n` is how many to show in each. */
export function suggestions(home, chosen, n = 4, extra = 0, meal = null) {
  const found = matches(home, extra, meal);
  return GROUPS.filter((g) => chosen.includes(g.id) && found.get(g.id).length).map((g) => {
    const all = found.get(g.id); const at = new Map(all.map((x) => [x.id, x]));
    // Dishes that need nothing else always come before those that need one more item.
    const ready = all.filter((x) => !x.needs.length); const first = vary(ready, byId, n);
    const ids = first.length < n ? [...first, ...vary(all.filter((x) => x.needs.length), byId, n - first.length)] : first;
    return { id: g.id, name: g.name, total: all.length, dishes: ids.map((id) => at.get(id)) };
  });
}

/** One varied list across every type, for when nobody has picked a type yet. */
export function best(home, n = 8, extra = 0, meal = null) {
  const all = [...matches(home, extra, meal).values()].flat().sort((a, b) => a.needs.length - b.needs.length || b.score - a.score);
  const at = new Map(all.map((x) => [x.id, x])); const ready = all.filter((x) => !x.needs.length);
  const first = vary(ready, byId, n); const rest = first.length < n ? vary(all.filter((x) => x.needs.length), byId, n - first.length) : [];
  return { total: all.length, dishes: [...first, ...rest].map((id) => at.get(id)) };
}

/** Which meal somebody opening the app now is most likely deciding. */
export const mealNow = (hour) => (hour < 10 || hour >= 22 ? 'breakfast' : hour < 15 ? 'lunch' : 'dinner');

/** Ideas before anything is ticked: tested dishes for this meal, on goal, new each day. */
export function ideas(home, slot, seed, n = 6) {
  const roll = (id) => { let h = seed; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9973; return h / 9973; };
  const list = recipes.filter((r) => !r.mine && r.slots.includes(slot) && check(r, home.profile).ok)
    .map((r) => ({ id: r.id, score: 100 + (meetsGoal(r, slot, home) ? 3 : 0) + (home.favourites?.includes(r.id) ? 2 : 0) + roll(r.id) * 5 })).sort((a, b) => b.score - a.score);
  return vary(list, byId, n);
}

/** Dishes close to this one: shared main ingredients first, then the same type and region. */
export function similar(id, home, n = 4) {
  const r = byId.get(id); const main = (x) => x.items.filter((i) => i.g >= 20).map((i) => i.id); const mine = main(r); const same = (x) => x.replace(/^(lib-|j-)/, '');
  return everyDish().filter((x) => x.id !== id && !x.mine && same(x.id) !== same(id) && check(x, home.profile, { ignoreTime: true }).ok && x.slots.some((s) => r.slots.includes(s)))
    .map((x) => { const both = main(x).filter((i) => mine.includes(i)); return { id: x.id, both: both.length, score: both.filter((i) => !['onion', 'tomato'].includes(i)).length * 4 + both.length + (x.kind === r.kind ? 2 : 0) + (x.cuisine === r.cuisine && r.cuisine !== 'Everyday' ? 1 : 0) + (x.library ? 0 : 1.5) }; })
    .filter((x) => x.both).sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1)).slice(0, n).map((x) => x.id);
}

/** Sorts typed items into ingredients we have recipes for and ones we don't. */
export function readKitchen(items) {
  const known = []; const other = [];
  for (const t of items) { const id = exactIngredient(t); if (id) known.push(id); else other.push(t.slice(0, 40)); }
  return { known: [...new Set(known)], other };
}
