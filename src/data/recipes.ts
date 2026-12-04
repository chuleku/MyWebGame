/** 제작 장소. hand = 어디서나, 그 외 = 해당 제작대 근처에서만 */
export type Station = 'hand' | 'workbench';

export interface ItemAmount {
  item: string;
  count: number;
}

export interface Recipe {
  id: string;
  result: ItemAmount;
  ingredients: ItemAmount[];
  station: Station;
}

export const STATION_NAMES: Record<Station, string> = {
  hand: '어디서나',
  workbench: '작업대',
};

export const RECIPES: Recipe[] = [
  {
    id: 'workbench',
    result: { item: 'workbench', count: 1 },
    ingredients: [{ item: 'wood', count: 8 }],
    station: 'hand',
  },
  {
    id: 'pickaxe_copper',
    result: { item: 'pickaxe_copper', count: 1 },
    ingredients: [
      { item: 'ore_copper', count: 8 },
      { item: 'stone', count: 4 },
    ],
    station: 'workbench',
  },
  {
    id: 'pickaxe_iron',
    result: { item: 'pickaxe_iron', count: 1 },
    ingredients: [
      { item: 'ore_iron', count: 8 },
      { item: 'ore_tin', count: 4 },
    ],
    station: 'workbench',
  },
  {
    id: 'hoe',
    result: { item: 'hoe', count: 1 },
    ingredients: [
      { item: 'wood', count: 3 },
      { item: 'ore_copper', count: 2 },
    ],
    station: 'workbench',
  },
  {
    id: 'watering_can',
    result: { item: 'watering_can', count: 1 },
    ingredients: [{ item: 'ore_copper', count: 5 }],
    station: 'workbench',
  },
  {
    id: 'fertilizer',
    result: { item: 'fertilizer', count: 3 },
    ingredients: [
      { item: 'mushroom', count: 1 },
      { item: 'dirt', count: 2 },
    ],
    station: 'hand',
  },
  {
    id: 'sword_wood',
    result: { item: 'sword_wood', count: 1 },
    ingredients: [{ item: 'wood', count: 6 }],
    station: 'workbench',
  },
  {
    id: 'sword_copper',
    result: { item: 'sword_copper', count: 1 },
    ingredients: [
      { item: 'ore_copper', count: 6 },
      { item: 'wood', count: 2 },
    ],
    station: 'workbench',
  },
  {
    id: 'sword_iron',
    result: { item: 'sword_iron', count: 1 },
    ingredients: [
      { item: 'ore_iron', count: 6 },
      { item: 'wood', count: 2 },
    ],
    station: 'workbench',
  },
  {
    id: 'dummy',
    result: { item: 'dummy', count: 1 },
    ingredients: [
      { item: 'wood', count: 4 },
      { item: 'dirt', count: 2 },
    ],
    station: 'workbench',
  },
];
