import { byId } from './catalog.js';
import { findIngredients } from './search.js';

/**
 * Checks text written by the model against the records it was given.
 * Anything it cannot support is thrown away and the plain answer is used.
 */
export function supported(reply, ids, cards, question) {
  if (typeof reply !== 'string' || !reply.trim() || reply.length > 600) return 'empty or too long';
  if (/https?:|www\.|youtu/i.test(reply)) return 'contains a link';
  if (!Array.isArray(ids) || !ids.length || ids.some((id) => !cards.some((c) => c.id === id))) return 'unknown recipe id';
  const chosen = cards.filter((c) => ids.includes(c.id));
  const numbers = new Set(chosen.flatMap((c) => [c.minutes, c.people, ...c.items.map((i) => Math.round(i.g))]).map(String));
  const bad = (reply.match(/\d+(?:\.\d+)?/g) ?? []).find((n) => !numbers.has(n));
  if (bad) return `number ${bad} is not in the records`;
  const allowed = new Set([...chosen.flatMap((c) => [...c.items.map((i) => i.id), ...c.leftOut, ...byId.get(c.id).sides.map((s) => ({ roti: 'atta' })[s.id] ?? s.id)]), ...findIngredients(question), ...chosen.flatMap((c) => findIngredients(c.name))]);
  const extra = findIngredients(reply).find((id) => !allowed.has(id));
  return extra ? `${extra} is not in the records` : null;
}
