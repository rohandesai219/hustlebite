import { everyDish, byId } from './catalog.js';
import { check } from './rules.js';
import { kitchenMatch } from './planner.js';
import { vary } from './search.js';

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

/** Dishes that cook with something from the kitchen list, best first, sorted into groups. */
function matches(home) {
  const found = new Map(GROUPS.map((g) => [g.id, []]));
  if (!home.have?.length) return found;
  for (const r of everyDish()) {
    if (!check(r, home.profile, { ignoreTime: true }).ok) continue;
    // Roti or rice on the side doesn't count as cooking with atta or rice.
    const uses = home.have.filter((id) => r.items.some((i) => i.id === id));
    if (!uses.length) continue;
    const { needs } = kitchenMatch(r, home);
    const score = uses.length * 3 - needs.length * 1.5 + (needs.length ? 0 : 1) + (r.library ? 0 : 0.4) + (home.favourites?.includes(r.id) ? 1 : 0);
    found.get(groupOf.get(r.kind)).push({ id: r.id, uses, needs, score });
  }
  for (const list of found.values()) list.sort((a, b) => b.score - a.score || byId.get(a.id).minutes - byId.get(b.id).minutes || (a.id < b.id ? -1 : 1));
  return found;
}

/** Only the groups that can really use what was ticked, with how many dishes each has. */
export function makeOptions(home) {
  const found = matches(home);
  return GROUPS.map((g) => ({ id: g.id, name: g.name, count: found.get(g.id).length })).filter((g) => g.count);
}

/** Suggestions for the chosen groups. `n` is how many to show in each. */
export function suggestions(home, chosen, n = 4) {
  const found = matches(home);
  return GROUPS.filter((g) => chosen.includes(g.id) && found.get(g.id).length).map((g) => {
    const all = found.get(g.id); const at = new Map(all.map((x) => [x.id, x]));
    return { id: g.id, name: g.name, total: all.length, dishes: vary(all, byId, n).map((id) => at.get(id)) };
  });
}
