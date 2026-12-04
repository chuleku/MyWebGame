export type TileId =
  | 'floor_dirt'
  | 'floor_stone'
  | 'floor_deep'
  | 'wall_dirt'
  | 'wall_stone'
  | 'wall_hard'
  | 'ore_copper'
  | 'ore_tin'
  | 'ore_iron'
  | 'bedrock'
  | 'workbench'
  | 'soil_dry'
  | 'soil_wet'
  | 'wall_root'
  | 'dummy';

/**
 * floor   = 바닥 (floor 레이어)
 * wall/ore/bedrock = 벽 (walls 레이어, 통과 불가)
 * station = 작업대 같은 설치형 제작대 (walls 레이어, 통과 불가, 캐면 회수)
 * soil    = 경작지 (soil 레이어, 통과 가능)
 * prop    = 허수아비 같은 설치형 소품 (walls 레이어, 통과 불가, 곡괭이로 회수)
 */
export type TileKind = 'floor' | 'wall' | 'ore' | 'bedrock' | 'station' | 'soil' | 'prop';

export interface TileDrop {
  item: string;
  min: number;
  max: number;
}

export interface TileDef {
  id: TileId;
  name: string;
  kind: TileKind;
  /** 기본 색 (플레이스홀더 타일 생성용) */
  color: number;
  /** 광석 알갱이 색 */
  oreColor?: number;
  /** 부수는 데 필요한 누적 데미지 */
  hp: number;
  /** 필요한 곡괭이 등급 (0 = 나무) */
  tier: number;
  drop?: TileDrop;
  /** 확률로 추가 드롭 (씨앗 등) */
  bonus?: { item: string; chance: number }[];
}

/** 배열 순서 = 타일셋 인덱스. 순서를 바꾸면 세이브 호환이 깨지므로 뒤에만 추가할 것. */
export const TILE_DEFS: TileDef[] = [
  { id: 'floor_dirt', name: '흙 바닥', kind: 'floor', color: 0x34251c, hp: 0, tier: 0 },
  { id: 'floor_stone', name: '돌 바닥', kind: 'floor', color: 0x26262e, hp: 0, tier: 0 },
  { id: 'floor_deep', name: '심층 바닥', kind: 'floor', color: 0x1e1928, hp: 0, tier: 0 },
  {
    id: 'wall_dirt', name: '흙벽', kind: 'wall', color: 0x8f6540, hp: 4, tier: 0,
    drop: { item: 'dirt', min: 1, max: 1 }, bonus: [{ item: 'seed_carrot', chance: 0.08 }],
  },
  {
    id: 'wall_stone', name: '돌벽', kind: 'wall', color: 0x7a7a88, hp: 8, tier: 0,
    drop: { item: 'stone', min: 1, max: 1 }, bonus: [{ item: 'spore_mushroom', chance: 0.06 }],
  },
  { id: 'wall_hard', name: '단단한 암석', kind: 'wall', color: 0x4b3f63, hp: 14, tier: 1, drop: { item: 'stone', min: 1, max: 1 } },
  { id: 'ore_copper', name: '구리 광맥', kind: 'ore', color: 0x7a7a88, oreColor: 0xd9853b, hp: 10, tier: 0, drop: { item: 'ore_copper', min: 1, max: 2 } },
  { id: 'ore_tin', name: '주석 광맥', kind: 'ore', color: 0x7a7a88, oreColor: 0xc9d3dc, hp: 14, tier: 1, drop: { item: 'ore_tin', min: 1, max: 2 } },
  { id: 'ore_iron', name: '철 광맥', kind: 'ore', color: 0x4b3f63, oreColor: 0xc0704f, hp: 24, tier: 1, drop: { item: 'ore_iron', min: 1, max: 2 } },
  { id: 'bedrock', name: '기반암', kind: 'bedrock', color: 0x1c1a22, hp: Infinity, tier: 99 },
  { id: 'workbench', name: '작업대', kind: 'station', color: 0x9a6a3a, hp: 3, tier: 0, drop: { item: 'workbench', min: 1, max: 1 } },
  { id: 'soil_dry', name: '경작지', kind: 'soil', color: 0x4a3122, hp: 0, tier: 0 },
  { id: 'soil_wet', name: '젖은 경작지', kind: 'soil', color: 0x2c1d15, hp: 0, tier: 0 },
  // 흙 속에 얽힌 나무뿌리. 캐면 나무가 나온다 (oreColor = 뿌리 색)
  {
    id: 'wall_root', name: '나무뿌리', kind: 'wall', color: 0x7a5232, oreColor: 0xc8925a, hp: 5, tier: 0,
    drop: { item: 'wood', min: 1, max: 2 },
  },
  // 무기 연습용. 무기로 치면 데미지 숫자만 뜨고 부서지지 않는다 (곡괭이로 캐면 회수)
  { id: 'dummy', name: '허수아비', kind: 'prop', color: 0xd8b860, hp: 3, tier: 0, drop: { item: 'dummy', min: 1, max: 1 } },
];

export const T = {} as Record<TileId, number>;
TILE_DEFS.forEach((d, i) => (T[d.id] = i));

/** 벽 앞면 타일 인덱스 = FACE_OFFSET + 벽 타일 인덱스 (타일셋 두 번째 줄) */
export const FACE_OFFSET = TILE_DEFS.length;

/** 플레이어가 통과할 수 없는 타일 인덱스 */
export const SOLID_INDICES = TILE_DEFS.flatMap((d, i) => (d.kind === 'floor' || d.kind === 'soil' ? [] : [i]));

export const TIER_NAMES = ['나무', '구리', '철'];

/** 벽 앞면(3/4 시점)을 그리는 타일인지 */
export const hasFace = (def: TileDef) => def.kind === 'wall' || def.kind === 'ore' || def.kind === 'bedrock';
