import { TILE, WORLD_H, WORLD_W } from '../config';
import { T } from '../data/tiles';
import { fbm, hash2, valueNoise } from './noise';

export interface WorldData {
  width: number;
  height: number;
  /** 바닥 타일 인덱스 (모든 칸에 존재) */
  floor: number[][];
  /** 벽 타일 인덱스, -1 = 비어 있음 */
  wall: number[][];
  /** 스폰 위치 (월드 px) */
  spawn: { x: number; y: number };
}

const START_RADIUS = 5;

/**
 * 중앙에서 바깥으로 갈수록 깊고 단단한 구역이 되는 원형 지하 맵.
 * 구역 0: 흙 + 구리 / 구역 1: 돌 + 구리·주석 / 구역 2: 단단한 암석 + 주석·철
 */
export function generateWorld(seed: number): WorldData {
  const W = WORLD_W;
  const H = WORLD_H;
  const cx = W / 2;
  const cy = H / 2;
  const floor: number[][] = [];
  const wall: number[][] = [];

  for (let y = 0; y < H; y++) {
    const floorRow: number[] = [];
    const wallRow: number[] = [];
    for (let x = 0; x < W; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      // 구역 경계를 노이즈로 흔들어 원이 티 나지 않게
      const d = dist + (fbm(x * 0.05, y * 0.05, seed + 7) - 0.5) * 18;
      const zone = d < 28 ? 0 : d < 60 ? 1 : 2;

      floorRow.push(zone === 0 ? T.floor_dirt : zone === 1 ? T.floor_stone : T.floor_deep);

      if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) {
        wallRow.push(T.bedrock);
        continue;
      }
      if (dist < START_RADIUS) {
        wallRow.push(-1);
        continue;
      }
      // 자연 동굴
      if (fbm(x * 0.08, y * 0.08, seed, 3) > 0.63) {
        wallRow.push(-1);
        continue;
      }
      // 광맥
      if (valueNoise(x * 0.45, y * 0.45, seed + 33) > 0.84) {
        const r = hash2(x, y, seed + 5);
        if (zone === 0) wallRow.push(T.ore_copper);
        else if (zone === 1) wallRow.push(r < 0.6 ? T.ore_copper : T.ore_tin);
        else wallRow.push(r < 0.3 ? T.ore_tin : T.ore_iron);
        continue;
      }
      wallRow.push(zone === 0 ? T.wall_dirt : zone === 1 ? T.wall_stone : T.wall_hard);
    }
    floor.push(floorRow);
    wall.push(wallRow);
  }

  return {
    width: W,
    height: H,
    floor,
    wall,
    spawn: { x: cx * TILE + TILE / 2, y: cy * TILE + TILE / 2 },
  };
}
