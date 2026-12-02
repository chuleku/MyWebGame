import type { Recipe, Station } from '../data/recipes';
import type { Inventory } from './Inventory';

export type CraftResult = 'ok' | 'no_station' | 'no_items' | 'full';

export function hasIngredients(r: Recipe, inv: Inventory): boolean {
  return r.ingredients.every((ing) => inv.count(ing.item) >= ing.count);
}

export function checkCraft(r: Recipe, inv: Inventory, stations: ReadonlySet<Station>): CraftResult {
  if (!stations.has(r.station)) return 'no_station';
  if (!hasIngredients(r, inv)) return 'no_items';
  if (!inv.canAdd(r.result.item, r.result.count)) return 'full';
  return 'ok';
}

export function craft(r: Recipe, inv: Inventory, stations: ReadonlySet<Station>): CraftResult {
  const res = checkCraft(r, inv, stations);
  if (res !== 'ok') return res;
  for (const ing of r.ingredients) inv.remove(ing.item, ing.count);
  inv.add(r.result.item, r.result.count);
  return 'ok';
}
