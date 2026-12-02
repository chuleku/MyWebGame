import Phaser from 'phaser';
import { LIGHT_RADIUS, TILE, ZOOM } from '../config';
import { ITEMS, type ItemDef } from '../data/items';
import { TILE_DEFS, hasFace, type TileDef } from '../data/tiles';
import { mulberry32 } from './noise';

/**
 * VARCO 에셋이 들어오기 전까지 쓰는 플레이스홀더 텍스처를 코드로 생성한다.
 * 실제 에셋으로 교체할 때는 PreloadScene에서 같은 키로 load 하면 된다.
 */

export const LIGHT_SIZE = Math.round(LIGHT_RADIUS * ZOOM * 2);

type Ctx = CanvasRenderingContext2D;

const css = (c: number) => '#' + c.toString(16).padStart(6, '0');

function shade(c: number, f: number): string {
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return css((ch((c >> 16) & 255) << 16) | (ch((c >> 8) & 255) << 8) | ch(c & 255));
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** 브레젠험 직선 (brush = 굵기) */
function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, color: string, brush = 1) {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  ctx.fillStyle = color;
  for (;;) {
    ctx.fillRect(x0, y0, brush, brush);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

export function createTextures(scene: Phaser.Scene) {
  createTileset(scene);
  createCracks(scene);
  createPlayer(scene);
  createItemIcons(scene);
  createLight(scene);
  createPixel(scene);
}

/**
 * 타일셋 2줄 구성:
 *  0번 줄 = 타일 본체 (벽은 윗면만)
 *  1번 줄 = 벽 앞면 (벽 바로 아래 빈 칸에 겹쳐 그림, 인덱스 = FACE_OFFSET + 벽 인덱스)
 */
function createTileset(scene: Phaser.Scene) {
  const tex = scene.textures.createCanvas('tiles', TILE_DEFS.length * TILE, TILE * 2)!;
  const ctx = tex.getContext();
  TILE_DEFS.forEach((def, i) => {
    ctx.save();
    ctx.translate(i * TILE, 0);
    drawTile(ctx, def, mulberry32(i * 977 + 13));
    if (hasFace(def)) {
      ctx.translate(0, TILE);
      drawFace(ctx, def, mulberry32(i * 331 + 7));
    }
    ctx.restore();
    tex.add(i, 0, i * TILE, 0, TILE, TILE); // 설치 미리보기 등에서 쓰는 개별 프레임
  });
  tex.refresh();
}

function drawFace(ctx: Ctx, def: TileDef, r: () => number) {
  rect(ctx, 0, 0, TILE, 5, shade(def.color, 0.5));
  rect(ctx, 0, 0, TILE, 1, shade(def.color, 0.65));
  for (let i = 0; i < 4; i++) rect(ctx, Math.floor(r() * 16), 1 + Math.floor(r() * 4), 1, 1, shade(def.color, 0.36));
  rect(ctx, 0, 5, TILE, 1, 'rgba(0,0,0,0.35)');
  rect(ctx, 0, 6, TILE, 2, 'rgba(0,0,0,0.15)');
}

function drawTile(ctx: Ctx, def: TileDef, r: () => number) {
  const ri = (n: number) => Math.floor(r() * n);
  if (def.kind === 'floor') {
    rect(ctx, 0, 0, TILE, TILE, css(def.color));
    for (let i = 0; i < 14; i++) rect(ctx, ri(16), ri(16), 1, 1, shade(def.color, r() < 0.5 ? 0.82 : 1.15));
    return;
  }
  if (def.kind === 'station') {
    drawWorkbench(ctx, def.color, 0);
    return;
  }
  // 벽 윗면
  rect(ctx, 0, 0, TILE, TILE, css(def.color));
  for (let i = 0; i < 20; i++) rect(ctx, ri(16), ri(16), 1, 1, shade(def.color, r() < 0.5 ? 0.85 : 1.12));
  rect(ctx, 0, 0, TILE, 1, shade(def.color, 1.2));
  rect(ctx, 0, 0, 1, TILE, shade(def.color, 1.1));
  rect(ctx, 0, TILE - 1, TILE, 1, shade(def.color, 0.8));
  rect(ctx, TILE - 1, 0, 1, TILE, shade(def.color, 0.85));

  if (def.kind === 'ore' && def.oreColor !== undefined) {
    for (let i = 0; i < 4; i++) {
      const x = 1 + ri(12);
      const y = 1 + ri(12);
      rect(ctx, x, y, 2, 2, css(def.oreColor));
      rect(ctx, x, y, 1, 1, shade(def.oreColor, 1.4));
      rect(ctx, x + 1, y + 1, 1, 1, shade(def.oreColor, 0.7));
    }
  }
  if (def.kind === 'bedrock') {
    for (let i = 0; i < 6; i++) line(ctx, ri(16), ri(16), ri(16), ri(16), shade(def.color, 0.6));
  }
}

/** 작업대: 나무 상판 + 다리 + 위에 놓인 도구 (배경 투명 → 바닥이 비침). oy = 세로 오프셋 */
function drawWorkbench(ctx: Ctx, c: number, oy: number) {
  rect(ctx, 0, 14 + oy, TILE, 2, 'rgba(0,0,0,0.35)'); // 그림자
  rect(ctx, 2, 9 + oy, 2, 6, shade(c, 0.55)); // 다리
  rect(ctx, 12, 9 + oy, 2, 6, shade(c, 0.55));
  rect(ctx, 0, 2 + oy, TILE, 8, '#1a120c'); // 상판 외곽
  rect(ctx, 1, 3 + oy, 14, 5, css(c)); // 상판 윗면
  rect(ctx, 1, 3 + oy, 14, 1, shade(c, 1.3));
  rect(ctx, 1, 6 + oy, 14, 1, shade(c, 0.8)); // 판자 이음새
  rect(ctx, 1, 8 + oy, 14, 1, shade(c, 0.6)); // 상판 앞면
  rect(ctx, 3, 1 + oy, 4, 2, '#8a8a96'); // 망치 머리
  rect(ctx, 5, 3 + oy, 1, 3, '#5a3a1e'); // 망치 자루
  rect(ctx, 10, 2 + oy, 3, 3, '#c9d3dc'); // 쇠 조각
}

/** 4단계 균열 오버레이 */
function createCracks(scene: Phaser.Scene) {
  const tex = scene.textures.createCanvas('cracks', TILE * 4, TILE)!;
  const ctx = tex.getContext();
  const segs = [
    [8, 6, 3, 2], [8, 6, 13, 4], [8, 6, 5, 11], [8, 6, 12, 10],
    [3, 2, 1, 6], [13, 4, 15, 1], [5, 11, 8, 11], [12, 10, 14, 8],
  ];
  for (let f = 0; f < 4; f++) {
    ctx.save();
    ctx.translate(f * TILE, 0);
    for (let s = 0; s < (f + 1) * 2; s++) {
      const [x0, y0, x1, y1] = segs[s];
      line(ctx, x0, y0, x1, y1, 'rgba(0,0,0,0.6)');
    }
    ctx.restore();
    tex.add(f, 0, f * TILE, 0, TILE, TILE);
  }
  tex.refresh();
}

function createPlayer(scene: Phaser.Scene) {
  const tex = scene.textures.createCanvas('player', TILE, TILE)!;
  const ctx = tex.getContext();
  rect(ctx, 3, 14, 10, 2, 'rgba(0,0,0,0.35)'); // 그림자
  rect(ctx, 5, 13, 2, 2, '#3a2a20'); // 다리
  rect(ctx, 9, 13, 2, 2, '#3a2a20');
  rect(ctx, 4, 8, 8, 5, '#3f7fbf'); // 몸통
  rect(ctx, 4, 8, 8, 1, '#5a9ad8');
  rect(ctx, 4, 11, 8, 1, '#6b4a2a'); // 벨트
  rect(ctx, 3, 9, 1, 3, '#f0c8a0'); // 팔
  rect(ctx, 12, 9, 1, 3, '#f0c8a0');
  rect(ctx, 5, 3, 6, 5, '#f0c8a0'); // 얼굴
  rect(ctx, 4, 1, 8, 3, '#e0a030'); // 헬멧
  rect(ctx, 5, 0, 6, 1, '#f0c050');
  rect(ctx, 7, 2, 2, 1, '#fff6a0'); // 헤드램프
  rect(ctx, 6, 5, 1, 1, '#222');
  rect(ctx, 9, 5, 1, 1, '#222');
  tex.refresh();
}

function createItemIcons(scene: Phaser.Scene) {
  for (const def of Object.values(ITEMS)) {
    const tex = scene.textures.createCanvas('item_' + def.id, TILE, TILE)!;
    drawIcon(tex.getContext(), def);
    tex.refresh();
  }
}

function drawIcon(ctx: Ctx, def: ItemDef) {
  const c = def.color;
  switch (def.icon) {
    case 'block':
      rect(ctx, 3, 4, 10, 9, '#111');
      rect(ctx, 4, 5, 8, 7, css(c));
      rect(ctx, 4, 5, 8, 2, shade(c, 1.3));
      rect(ctx, 4, 10, 8, 2, shade(c, 0.65));
      break;
    case 'ore': {
      const rock = 0x6b6b78;
      rect(ctx, 4, 4, 8, 9, '#111');
      rect(ctx, 3, 5, 10, 7, '#111');
      rect(ctx, 5, 5, 6, 7, css(rock));
      rect(ctx, 4, 6, 8, 5, css(rock));
      rect(ctx, 5, 5, 6, 1, shade(rock, 1.3));
      for (const [x, y] of [[5, 7], [8, 6], [9, 9], [6, 10]]) {
        rect(ctx, x, y, 2, 2, css(c));
        rect(ctx, x, y, 1, 1, shade(c, 1.4));
      }
      break;
    }
    case 'station':
      drawWorkbench(ctx, c, 0);
      break;
    case 'pickaxe':
      line(ctx, 3, 13, 10, 6, '#111', 2);
      line(ctx, 4, 12, 10, 6, '#8a5a2b', 1);
      line(ctx, 3, 4, 7, 2, '#111', 2);
      line(ctx, 7, 2, 11, 3, '#111', 2);
      line(ctx, 11, 3, 13, 6, '#111', 2);
      line(ctx, 13, 6, 14, 11, '#111', 2);
      line(ctx, 4, 4, 7, 3, css(c));
      line(ctx, 7, 3, 11, 4, css(c));
      line(ctx, 11, 4, 12, 6, css(c));
      line(ctx, 12, 6, 13, 10, css(c));
      rect(ctx, 7, 3, 2, 1, shade(c, 1.4));
      break;
  }
}

/** 어둠을 지우는 원형 그라디언트 (화면 좌표 크기) */
function createLight(scene: Phaser.Scene) {
  const tex = scene.textures.createCanvas('light', LIGHT_SIZE, LIGHT_SIZE)!;
  const ctx = tex.getContext();
  const r = LIGHT_SIZE / 2;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, LIGHT_SIZE, LIGHT_SIZE);
  tex.refresh();
}

function createPixel(scene: Phaser.Scene) {
  const tex = scene.textures.createCanvas('pixel', 2, 2)!;
  rect(tex.getContext(), 0, 0, 2, 2, '#fff');
  tex.refresh();
}
