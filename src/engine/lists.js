import { byId } from './catalog.js';
import { shopping } from './planner.js';

/** Dates are plain local "YYYY-MM-DD" text, so a list never shifts by a day across time zones. */
export const iso = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };

export function rangeLabel(from, to) {
  const a = toDate(from); const b = toDate(to); const day = (d, o) => d.toLocaleDateString('en-IN', o);
  if (from === to) return day(a, { day: 'numeric', month: 'short' });
  const same = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  return `${day(a, same ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} to ${day(b, { day: 'numeric', month: 'short' })}`;
}

/** What is wrong with a pair of dates, or null. */
export function dateProblem(from, to) {
  if (!/^\d{4}-\d\d-\d\d$/.test(from) || !/^\d{4}-\d\d-\d\d$/.test(to)) return 'Choose both dates.';
  if (to < from) return 'The “to” date is before the “from” date.';
  return addDays(from, 30) < to ? 'Keep a list to 31 days or less.' : null;
}

/** "Milk 2 L, soap" becomes two items. */
export const splitItems = (text) => text.split(/[\n,;]+/).map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 80)).filter(Boolean).slice(0, 50);

/** What the plan needs on the days inside this list, or null when none of its days fall in the dates. */
export function planNeeds(home, plan, start, from, to) {
  if (!plan || !start) return null;
  const days = plan.filter((_, i) => { const d = addDays(iso(start), i); return d >= from && d <= to; });
  if (!days.some((day) => day.some((m) => m.dish))) return null;
  return { items: shopping(home, days).flatMap(([, list]) => list), spices: [...new Set(days.flat().flatMap((m) => (m.dish ? byId.get(m.dish).spices.map((s) => s.id) : [])))], have: home.have ?? [] };
}

/**
 * Keeps each list in step with the plan while their dates overlap. Once the plan moves on, the list keeps
 * its last copy. A tick stays unless the plan now needs more of that item. Returns the same array if nothing changed.
 */
export function syncLists(lists, home, plan, start) {
  let changed = false;
  const next = lists.map((l) => {
    const fresh = planNeeds(home, plan, start, l.from, l.to);
    if (!fresh || JSON.stringify(fresh) === JSON.stringify(l.plan)) return l;
    changed = true;
    const old = new Map((l.plan?.items ?? []).map((x) => [x.id, x.g])); const now = new Map(fresh.items.map((x) => [x.id, x.g]));
    return { ...l, plan: fresh, ticked: l.ticked.filter((id) => id.startsWith('s-') || (now.has(id) && now.get(id) <= (old.get(id) ?? 0) * 1.05)) };
  });
  return changed ? next : lists;
}
