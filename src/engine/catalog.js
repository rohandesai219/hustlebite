import recipes from '../../data/recipes.json' with { type: 'json' };
import tags from '../../data/tags.json' with { type: 'json' };
import { library } from './library.js';
import ingredients from '../../data/ingredients.json' with { type: 'json' };
import spices from '../../data/spices.json' with { type: 'json' };
import jain from '../../data/jain-rules.json' with { type: 'json' };

for (const r of recipes) Object.assign(r, tags[r.id]);
/** `recipes` is the 63 with checked videos, which the weekly plan uses. `library` is what Ask adds on top. */
export { recipes, library, ingredients, spices, jain };
export const byId = new Map([...recipes, ...library].map((r) => [r.id, r]));
export const everyDish = () => [...recipes.filter((r) => !r.mine), ...library];
/** Adds the person's own dishes (made here, kept in their browser) next to the catalog. */
export function setOwnRecipes(list) {
  for (let i = recipes.length - 1; i >= 0; i--) if (recipes[i].mine) { byId.delete(recipes[i].id); recipes.splice(i, 1); }
  for (const r of list) if (!byId.has(r.id)) { recipes.push(r); byId.set(r.id, r); }
}
export const CATALOG_VERSION = '2026-12-24-1134';

/** Shop-bought blends: whether they hold onion or garlic powder depends on the packet. */
export const PACKAGED_BLENDS = ['garam', 'chaat', 'chole', 'sambar', 'hing'];

/** What one portion of each side adds, in grams per person. */
export function sideItems(side, isJain) {
  switch (side.id) {
    case 'roti': return [{ id: 'atta', g: 30 * side.qty }];
    case 'rice': return [{ id: 'rice', g: 60 * side.qty }];
    case 'curd': return [{ id: 'curd', g: side.qty }];
    case 'salad': return [{ id: 'cucumber', g: 60 }, isJain ? { id: 'tomato', g: 40 } : { id: 'carrot', g: 30 }];
    default: throw new Error(`Unknown side ${side.id}`);
  }
}
