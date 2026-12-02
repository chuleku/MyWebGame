import type { TileId } from './tiles';

export type ToolType = 'pickaxe' | 'hoe' | 'watering_can';

export interface ToolStats {
  type: ToolType;
  /** 곡괭이 등급 (곡괭이 외에는 0) */
  tier: number;
  /** 채광 데미지 (곡괭이 외에는 0) */
  damage: number;
  cooldownMs: number;
}

export type IconStyle = 'block' | 'ore' | 'pickaxe' | 'station' | 'hoe' | 'can' | 'seed' | 'crop' | 'log' | 'powder';

export interface ItemDef {
  id: string;
  name: string;
  kind: 'material' | 'tool' | 'seed' | 'food';
  icon: IconStyle;
  color: number;
  maxStack: number;
  tool?: ToolStats;
  /** 우클릭으로 설치할 수 있는 블록이면 설치될 벽 타일 */
  places?: TileId;
  /** 씨앗이면 심었을 때 자라는 작물 id (data/crops.ts) */
  plants?: string;
  /** 자라는 작물에 우클릭하면 즉시 이만큼 단계를 올려 주는 아이템 (비료) */
  growStages?: number;
}

const defs: ItemDef[] = [
  // 재료
  { id: 'dirt', name: '흙', kind: 'material', icon: 'block', color: 0x8f6540, maxStack: 99, places: 'wall_dirt' },
  { id: 'wood', name: '나무', kind: 'material', icon: 'log', color: 0xa87444, maxStack: 99 },
  { id: 'stone', name: '돌', kind: 'material', icon: 'block', color: 0x7a7a88, maxStack: 99, places: 'wall_stone' },
  { id: 'ore_copper', name: '구리 광석', kind: 'material', icon: 'ore', color: 0xd9853b, maxStack: 99 },
  { id: 'ore_tin', name: '주석 광석', kind: 'material', icon: 'ore', color: 0xc9d3dc, maxStack: 99 },
  { id: 'ore_iron', name: '철 광석', kind: 'material', icon: 'ore', color: 0xc0704f, maxStack: 99 },
  { id: 'workbench', name: '작업대', kind: 'material', icon: 'station', color: 0x9a6a3a, maxStack: 9, places: 'workbench' },

  // 도구
  {
    id: 'pickaxe_wood', name: '나무 곡괭이', kind: 'tool', icon: 'pickaxe', color: 0xa07040, maxStack: 1,
    tool: { type: 'pickaxe', tier: 0, damage: 2, cooldownMs: 300 },
  },
  {
    id: 'pickaxe_copper', name: '구리 곡괭이', kind: 'tool', icon: 'pickaxe', color: 0xd9853b, maxStack: 1,
    tool: { type: 'pickaxe', tier: 1, damage: 4, cooldownMs: 260 },
  },
  {
    id: 'pickaxe_iron', name: '철 곡괭이', kind: 'tool', icon: 'pickaxe', color: 0xb8bcc8, maxStack: 1,
    tool: { type: 'pickaxe', tier: 2, damage: 6, cooldownMs: 220 },
  },
  {
    id: 'hoe', name: '괭이', kind: 'tool', icon: 'hoe', color: 0xd9853b, maxStack: 1,
    tool: { type: 'hoe', tier: 0, damage: 0, cooldownMs: 250 },
  },
  {
    id: 'watering_can', name: '물뿌리개', kind: 'tool', icon: 'can', color: 0x6fa8dc, maxStack: 1,
    tool: { type: 'watering_can', tier: 0, damage: 0, cooldownMs: 200 },
  },

  // 씨앗 / 작물
  { id: 'seed_carrot', name: '당근 씨앗', kind: 'seed', icon: 'seed', color: 0xf08a24, maxStack: 99, plants: 'carrot' },
  { id: 'spore_mushroom', name: '버섯 포자', kind: 'seed', icon: 'seed', color: 0x7fd3ff, maxStack: 99, plants: 'mushroom' },
  { id: 'carrot', name: '당근', kind: 'food', icon: 'crop', color: 0xf08a24, maxStack: 99 },
  { id: 'mushroom', name: '동굴버섯', kind: 'food', icon: 'crop', color: 0x7fd3ff, maxStack: 99 },
  { id: 'fertilizer', name: '비료', kind: 'material', icon: 'powder', color: 0x9be36a, maxStack: 99, growStages: 1 },
];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(defs.map((d) => [d.id, d]));

/** 곡괭이를 들고 있지 않을 때 (맨손) */
export const HAND: ToolStats = { type: 'pickaxe', tier: 0, damage: 1, cooldownMs: 450 };
