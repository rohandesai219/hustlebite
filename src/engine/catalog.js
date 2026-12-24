import recipes from '../../data/recipes.json' with { type: 'json' };
import ingredients from '../../data/ingredients.json' with { type: 'json' };
import spices from '../../data/spices.json' with { type: 'json' };
import jain from '../../data/jain-rules.json' with { type: 'json' };

export { recipes, ingredients, spices, jain };
export const byId = new Map(recipes.map((r) => [r.id, r]));
/** Adds the person's own dishes (made here, kept in their browser) next to the catalog. */
export function setOwnRecipes(list) {
  for (let i = recipes.length - 1; i >= 0; i--) if (recipes[i].mine) { byId.delete(recipes[i].id); recipes.splice(i, 1); }
  for (const r of list) if (!byId.has(r.id)) { recipes.push(r); byId.set(r.id, r); }
}
export const CATALOG_VERSION = '2026-12-24';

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
