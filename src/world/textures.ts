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
  createCrops(scene);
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
  if (def.kind === 'prop') {
    drawDummy(ctx, def.color);
    return;
  }
  if (def.kind === 'soil') {
    // 경작지: 이랑 3줄 (어두운 고랑 + 밝은 두둑)
    rect(ctx, 1, 1, TILE - 2, TILE - 2, css(def.color));
    for (const y of [2, 7, 12]) {
      rect(ctx, 2, y, TILE - 4, 1, shade(def.color, 1.35));
      rect(ctx, 2, y + 2, TILE - 4, 1, shade(def.color, 0.6));
    }
    if (def.id === 'soil_wet') for (let i = 0; i < 5; i++) rect(ctx, 2 + ri(12), 2 + ri(12), 1, 1, '#4a6a8a');
    return;
  }
  // 벽 윗면
  rect(ctx, 0, 0, TILE, TILE, css(def.color));
  for (let i = 0; i < 20; i++) rect(ctx, ri(16), ri(16), 1, 1, shade(def.color, r() < 0.5 ? 0.85 : 1.12));
  rect(ctx, 0, 0, TILE, 1, shade(def.color, 1.2));
  rect(ctx, 0, 0, 1, TILE, shade(def.color, 1.1));
  rect(ctx, 0, TILE - 1, TILE, 1, shade(def.color, 0.8));
  rect(ctx, TILE - 1, 0, 1, TILE, shade(def.color, 0.85));

  if (def.id === 'wall_root' && def.oreColor !== undefined) {
    // 구불구불한 뿌리 줄기 (그림자 → 본체 → 하이라이트 순)
    const roots = [
      [0, 4, 6, 6, 10, 3, 15, 5],
      [2, 15, 5, 10, 9, 11, 13, 8],
      [7, 0, 6, 4],
    ];
    for (const pts of roots) {
      for (let i = 0; i + 3 < pts.length; i += 2) line(ctx, pts[i], pts[i + 1] + 1, pts[i + 2], pts[i + 3] + 1, shade(def.color, 0.6), 1);
    }
    for (const pts of roots) {
      for (let i = 0; i + 3 < pts.length; i += 2) line(ctx, pts[i], pts[i + 1], pts[i + 2], pts[i + 3], css(def.oreColor), 1);
    }
    rect(ctx, 6, 6, 1, 1, shade(def.oreColor, 1.3));
    rect(ctx, 9, 11, 1, 1, shade(def.oreColor, 1.3));
  }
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

/** 허수아비: 나무 기둥 + 가로대 + 짚 몸통 + 과녁 그려진 자루 머리 (배경 투명) */
function drawDummy(ctx: Ctx, c: number) {
  rect(ctx, 3, 14, 10, 2, 'rgba(0,0,0,0.35)'); // 그림자
  rect(ctx, 7, 8, 2, 7, '#111'); // 기둥
  rect(ctx, 7, 9, 1, 6, '#8a5a2b');
  rect(ctx, 1, 6, 14, 3, '#111'); // 가로대(팔)
  rect(ctx, 2, 7, 12, 1, '#8a5a2b');
  rect(ctx, 4, 5, 8, 7, '#111'); // 짚 몸통
  rect(ctx, 5, 6, 6, 5, css(c));
  rect(ctx, 5, 6, 6, 1, shade(c, 1.25));
  rect(ctx, 6, 8, 1, 2, shade(c, 0.7));
  rect(ctx, 9, 7, 1, 3, shade(c, 0.7));
  rect(ctx, 5, 0, 6, 6, '#111'); // 머리
  rect(ctx, 6, 1, 4, 4, '#d8c8a8');
  rect(ctx, 7, 2, 2, 2, '#d04040'); // 과녁
  rect(ctx, 7, 2, 1, 1, '#ff7070');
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
    case 'hoe':
      line(ctx, 3, 14, 11, 4, '#111', 2);
      line(ctx, 4, 13, 11, 5, '#8a5a2b');
      rect(ctx, 8, 1, 7, 4, '#111');
      rect(ctx, 9, 2, 5, 2, css(c));
      rect(ctx, 12, 4, 3, 4, '#111');
      rect(ctx, 13, 4, 1, 3, css(c));
      rect(ctx, 9, 2, 2, 1, shade(c, 1.4));
      break;
    case 'can':
      rect(ctx, 3, 6, 9, 8, '#111');
      rect(ctx, 4, 7, 7, 6, css(c));
      rect(ctx, 4, 7, 7, 1, shade(c, 1.3));
      rect(ctx, 4, 12, 7, 1, shade(c, 0.7));
      line(ctx, 11, 9, 14, 5, '#111', 2);
      rect(ctx, 14, 4, 2, 2, css(c));
      line(ctx, 4, 6, 6, 3, '#111');
      line(ctx, 6, 3, 10, 3, '#111');
      line(ctx, 10, 3, 11, 6, '#111');
      break;
    case 'seed':
      // 작은 씨앗 주머니 + 씨앗 색 점
      rect(ctx, 4, 6, 8, 8, '#111');
      rect(ctx, 5, 7, 6, 6, '#c8a878');
      rect(ctx, 6, 4, 4, 3, '#111');
      rect(ctx, 7, 5, 2, 1, '#a88858');
      rect(ctx, 6, 9, 2, 2, css(c));
      rect(ctx, 9, 10, 1, 1, css(c));
      break;
    case 'crop':
      drawProduce(ctx, def.id, c);
      break;
    case 'sword':
      // 왼쪽 아래 손잡이 → 오른쪽 위 칼끝 (CombatSystem이 이 방향을 기준으로 회전시킴)
      line(ctx, 5, 10, 13, 2, '#111', 3);
      line(ctx, 6, 10, 13, 3, css(c), 1);
      line(ctx, 6, 9, 12, 3, shade(c, 1.35), 1);
      line(ctx, 3, 8, 8, 13, '#111', 2); // 가드
      line(ctx, 4, 8, 8, 12, '#8a8a96', 1);
      line(ctx, 2, 14, 5, 11, '#111', 2); // 손잡이
      rect(ctx, 3, 12, 1, 1, '#6a4a2a');
      rect(ctx, 4, 11, 1, 1, '#6a4a2a');
      rect(ctx, 1, 14, 2, 2, '#111');
      rect(ctx, 1, 14, 1, 1, '#c9a040');
      break;
    case 'dummy':
      drawDummy(ctx, c);
      break;
    case 'log':
      // 통나무: 옆면 + 오른쪽 끝 나이테
      rect(ctx, 2, 5, 12, 8, '#111');
      rect(ctx, 3, 6, 9, 6, css(c));
      rect(ctx, 3, 6, 9, 1, shade(c, 1.25));
      rect(ctx, 3, 10, 9, 1, shade(c, 0.7));
      rect(ctx, 5, 8, 3, 1, shade(c, 0.75));
      rect(ctx, 11, 6, 2, 6, '#e0b878');
      rect(ctx, 12, 8, 1, 2, '#a87444');
      break;
    case 'powder':
      // 작은 자루 + 위로 넘친 초록 가루
      rect(ctx, 4, 6, 8, 8, '#111');
      rect(ctx, 5, 7, 6, 6, '#d8c8a8');
      rect(ctx, 5, 12, 6, 1, '#b0a080');
      rect(ctx, 5, 4, 6, 3, '#111');
      rect(ctx, 6, 5, 4, 2, css(c));
      rect(ctx, 7, 4, 2, 1, shade(c, 1.3));
      rect(ctx, 7, 9, 2, 2, css(c));
      rect(ctx, 12, 3, 1, 1, shade(c, 1.3));
      rect(ctx, 3, 4, 1, 1, shade(c, 1.3));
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

function drawProduce(ctx: Ctx, id: string, c: number) {
  if (id === 'carrot') {
    line(ctx, 4, 13, 10, 6, '#111', 3);
    line(ctx, 5, 12, 10, 7, css(c), 2);
    rect(ctx, 7, 9, 1, 1, shade(c, 0.6));
    line(ctx, 10, 6, 13, 2, '#3f9a3a', 1);
    line(ctx, 10, 6, 14, 5, '#5fbf4a', 1);
    line(ctx, 10, 6, 11, 2, '#5fbf4a', 1);
  } else {
    drawMushroom(ctx, 3, 3, 10, c);
  }
}

/** 버섯 하나: (x, y) = 갓 왼쪽 위, w = 갓 너비 */
function drawMushroom(ctx: Ctx, x: number, y: number, w: number, c: number) {
  const h = Math.max(2, Math.round(w / 3));
  const stemW = Math.max(1, Math.round(w / 4));
  const sx = x + Math.floor((w - stemW) / 2);
  // 줄기
  rect(ctx, sx - 1, y + h, stemW + 2, h + 3, '#111');
  rect(ctx, sx, y + h + 1, stemW, h + 1, '#d8ccb4');
  // 갓 (외곽선 → 채움 → 큰 갓만 하이라이트·점무늬)
  rect(ctx, x + 1, y - 1, w - 2, 1, '#111');
  rect(ctx, x, y, w, h + 1, '#111');
  rect(ctx, x + 1, y, w - 2, h, css(c));
  rect(ctx, x + 1, y + h - 1, w - 2, 1, shade(c, 0.65));
  if (h >= 3) {
    rect(ctx, x + 2, y, w - 4, 1, shade(c, 1.3));
    rect(ctx, x + 2, y + 1, 1, 1, '#fff');
    rect(ctx, x + w - 4, y + 1, 1, 1, '#fff');
  }
}

/** 작물 성장 단계 텍스처: 'crop_<id>' 4프레임 (원점은 칸 아래 가운데 기준으로 쓰도록 16x16) */
function createCrops(scene: Phaser.Scene) {
  for (const id of ['carrot', 'mushroom']) {
    const tex = scene.textures.createCanvas('crop_' + id, TILE * 4, TILE)!;
    const ctx = tex.getContext();
    for (let s = 0; s < 4; s++) {
      ctx.save();
      ctx.translate(s * TILE, 0);
      rect(ctx, 4, 14, 8, 1, 'rgba(0,0,0,0.3)');
      if (id === 'carrot') drawCarrotStage(ctx, s);
      else drawMushroomStage(ctx, s);
      ctx.restore();
      tex.add(s, 0, s * TILE, 0, TILE, TILE);
    }
    tex.refresh();
  }
}

function drawCarrotStage(ctx: Ctx, s: number) {
  const g1 = '#3f9a3a';
  const g2 = '#6fd45a';
  if (s === 0) {
    rect(ctx, 6, 12, 4, 2, '#5a3a24');
    rect(ctx, 7, 12, 1, 1, '#e0b080');
    rect(ctx, 9, 13, 1, 1, '#e0b080');
    return;
  }
  if (s === 1) {
    line(ctx, 8, 13, 8, 10, g1);
    rect(ctx, 6, 9, 2, 1, g2);
    rect(ctx, 9, 9, 2, 1, g2);
    return;
  }
  const top = s === 2 ? 6 : 3;
  line(ctx, 8, 13, 5, top + 1, g1);
  line(ctx, 8, 13, 8, top, g2);
  line(ctx, 8, 13, 11, top + 1, g1);
  line(ctx, 8, 12, 4, top + 4, g2);
  line(ctx, 8, 12, 12, top + 4, g2);
  if (s === 3) {
    rect(ctx, 6, 11, 4, 3, '#111');
    rect(ctx, 7, 11, 2, 2, '#f08a24');
    rect(ctx, 7, 11, 1, 1, '#ffc070');
  }
}

function drawMushroomStage(ctx: Ctx, s: number) {
  const c = 0x7fd3ff;
  if (s === 0) {
    rect(ctx, 6, 12, 1, 1, css(c));
    rect(ctx, 9, 11, 1, 1, css(c));
    rect(ctx, 8, 13, 1, 1, shade(c, 0.7));
    return;
  }
  if (s === 1) {
    drawMushroom(ctx, 5, 9, 6, c);
    return;
  }
  if (s === 2) {
    drawMushroom(ctx, 4, 6, 7, c);
    return;
  }
  drawMushroom(ctx, 1, 2, 10, c);
  drawMushroom(ctx, 10, 8, 5, 0x9fe0ff);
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
