import { TILE, WORLD_H, WORLD_W } from '../config';
import { T } from '../data/tiles';
import { fbm, hash2, mulberry32, valueNoise } from './noise';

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
      // 흙 구역: 돌 덩어리와 나무뿌리가 섞여 있어 초반 재료를 가까이서 구할 수 있다
      if (zone === 0) {
        if (valueNoise(x * 0.22, y * 0.22, seed + 55) > 0.74) {
          wallRow.push(T.wall_stone);
          continue;
        }
        if (valueNoise(x * 0.3, y * 0.3, seed + 77) > 0.76) {
          wallRow.push(T.wall_root);
          continue;
        }
      }
      wallRow.push(zone === 0 ? T.wall_dirt : zone === 1 ? T.wall_stone : T.wall_hard);
    }
    floor.push(floorRow);
    wall.push(wallRow);
  }

  // 시드와 상관없이 시작 지점 가까이에 돌·나무뿌리가 꼭 있도록 보장
  const rand = mulberry32(seed + 99);
  ensureNear(wall, cx, cy, T.wall_stone, rand);
  ensureNear(wall, cx, cy, T.wall_root, rand);

  return {
    width: W,
    height: H,
    floor,
    wall,
    spawn: { x: cx * TILE + TILE / 2, y: cy * TILE + TILE / 2 },
  };
}

const NEAR_RADIUS = 10;

/**
 * 시작 지점 NEAR_RADIUS칸 안에 tile이 하나도 없으면,
 * 시작 공터 바로 바깥(반경 6~8)에 작은 덩어리를 심는다. 기존 벽만 바꾸고 빈 칸(동굴)은 건드리지 않는다.
 */
function ensureNear(wall: number[][], cx: number, cy: number, tile: number, rand: () => number) {
  for (let y = cy - NEAR_RADIUS; y <= cy + NEAR_RADIUS; y++) {
    for (let x = cx - NEAR_RADIUS; x <= cx + NEAR_RADIUS; x++) {
      if (Math.hypot(x - cx, y - cy) <= NEAR_RADIUS && wall[y]?.[x] === tile) return;
    }
  }
  // 고른 자리가 동굴(빈 칸)이라 하나도 못 심었으면 다른 방향으로 다시 시도
  for (let attempt = 0; attempt < 16; attempt++) {
    const angle = rand() * Math.PI * 2;
    const r = START_RADIUS + 1 + rand() * 2;
    const ox = Math.round(cx + Math.cos(angle) * r);
    const oy = Math.round(cy + Math.sin(angle) * r);
    let placed = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (Math.abs(dx) + Math.abs(dy) === 2 && rand() < 0.5) continue; // 모서리는 반반 → 덜 네모나게
        const x = ox + dx;
        const y = oy + dy;
        if (wall[y]?.[x] !== undefined && wall[y][x] >= 0 && Math.hypot(x - cx, y - cy) >= START_RADIUS) {
          wall[y][x] = tile;
          placed++;
        }
      }
    }
    if (placed > 0) return;
  }
}
