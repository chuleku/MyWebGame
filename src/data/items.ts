import type { TileId } from './tiles';

export interface ToolStats {
  type: 'pickaxe';
  tier: number;
  damage: number;
  cooldownMs: number;
}

export type IconStyle = 'block' | 'ore' | 'pickaxe' | 'station';

export interface ItemDef {
  id: string;
  name: string;
  kind: 'material' | 'tool';
  icon: IconStyle;
  color: number;
  maxStack: number;
  tool?: ToolStats;
  /** 우클릭으로 설치할 수 있는 블록이면 설치될 벽 타일 */
  places?: TileId;
}

const defs: ItemDef[] = [
  { id: 'dirt', name: '흙', kind: 'material', icon: 'block', color: 0x8f6540, maxStack: 99, places: 'wall_dirt' },
  { id: 'stone', name: '돌', kind: 'material', icon: 'block', color: 0x7a7a88, maxStack: 99, places: 'wall_stone' },
  { id: 'ore_copper', name: '구리 광석', kind: 'material', icon: 'ore', color: 0xd9853b, maxStack: 99 },
  { id: 'ore_tin', name: '주석 광석', kind: 'material', icon: 'ore', color: 0xc9d3dc, maxStack: 99 },
  { id: 'ore_iron', name: '철 광석', kind: 'material', icon: 'ore', color: 0xc0704f, maxStack: 99 },
  { id: 'workbench', name: '작업대', kind: 'material', icon: 'station', color: 0x9a6a3a, maxStack: 9, places: 'workbench' },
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
];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(defs.map((d) => [d.id, d]));

/** 곡괭이를 들고 있지 않을 때 (맨손) */
export const HAND: ToolStats = { type: 'pickaxe', tier: 0, damage: 1, cooldownMs: 450 };
