import Phaser from 'phaser';
import { PLACE_REACH, TILE } from '../config';
import { CROP_STAGES, CROPS, DRY_GROWTH, type CropDef } from '../data/crops';
import type { ItemDef } from '../data/items';
import { T } from '../data/tiles';
import { burst } from '../world/effects';

interface Crop {
  def: CropDef;
  stage: number;
  /** 현재 단계에서 쌓인 성장 시간(ms) */
  progress: number;
  sprite: Phaser.GameObjects.Image;
}

interface Plot {
  x: number;
  y: number;
  wet: boolean;
  crop: Crop | null;
}

export interface FarmingHooks {
  /** 이 칸을 경작할 수 있는지 (흙 바닥 + 벽 없음) */
  canTill(x: number, y: number): boolean;
  spawnDrop(worldX: number, worldY: number, item: string, count: number): void;
  consumeSelected(n: number): boolean;
  toast(msg: string): void;
}

type Action = 'till' | 'water' | 'plant' | 'harvest' | 'boost';

type Point = { x: number; y: number };

/**
 * 경작지(plot)와 작물 상태를 관리한다.
 *  - 괭이 좌클릭: 흙 바닥 → 경작지
 *  - 물뿌리개 좌클릭: 경작지 적시기 (물 준 칸은 100%, 마른 칸은 DRY_GROWTH 속도로 성장)
 *  - 씨앗 우클릭: 빈 경작지에 심기
 *  - 다 자란 작물 우클릭: 수확 (들고 있는 아이템과 무관)
 * 작물이 한 단계 자랄 때마다 경작지는 다시 마른다.
 */
export class FarmingSystem {
  private plots = new Map<number, Plot>();
  private outline: Phaser.GameObjects.Graphics;
  private nextActAt = 0;

  constructor(
    private scene: Phaser.Scene,
    private soil: Phaser.Tilemaps.TilemapLayer,
    private hooks: FarmingHooks,
  ) {
    this.outline = scene.add.graphics().setDepth(8);
  }

  hasCrop(x: number, y: number) {
    return !!this.plotAt(x, y)?.crop;
  }

  /** 경작지를 없앤다 (그 칸에 벽을 설치할 때) */
  removePlot(x: number, y: number) {
    const p = this.plotAt(x, y);
    if (!p) return;
    p.crop?.sprite.destroy();
    this.plots.delete(this.key(x, y));
    this.soil.removeTileAt(x, y);
  }

  /** @returns 이번 프레임에 우클릭을 사용했으면 true (설치와 겹치지 않도록) */
  update(time: number, delta: number, from: Point, aim: Point, left: boolean, right: boolean, held: ItemDef | null): boolean {
    this.grow(delta);
    this.outline.clear();

    const tx = Math.floor(aim.x / TILE);
    const ty = Math.floor(aim.y / TILE);
    const inReach = Math.hypot(tx * TILE + TILE / 2 - from.x, ty * TILE + TILE / 2 - from.y) <= PLACE_REACH;
    const plot = this.plotAt(tx, ty);
    const mature = !!plot?.crop && plot.crop.stage >= CROP_STAGES - 1;

    const rightAction: Action | null = mature ? 'harvest' : held?.growStages ? 'boost' : held?.plants ? 'plant' : null;
    const toolType = held?.tool?.type;
    const leftAction: Action | null = toolType === 'hoe' ? 'till' : toolType === 'watering_can' ? 'water' : null;

    const shown = rightAction ?? leftAction;
    if (!shown) return false;
    const valid = inReach && this.isValid(shown, tx, ty);
    const color = shown === 'harvest' ? (inReach ? 0xffd36b : 0xff5050) : valid ? 0x9cff9c : 0xff5050;
    this.drawOutline(tx, ty, color);

    if (time < this.nextActAt) return right && rightAction !== null;

    if (right && rightAction) {
      if (inReach && this.isValid(rightAction, tx, ty)) {
        this.nextActAt = time + 200;
        this.act(rightAction, tx, ty, held);
      }
      return true;
    }
    if (left && leftAction && inReach && this.isValid(leftAction, tx, ty)) {
      this.nextActAt = time + (held?.tool?.cooldownMs ?? 250);
      this.act(leftAction, tx, ty, held);
    }
    return false;
  }

  private isValid(action: Action, x: number, y: number): boolean {
    const plot = this.plotAt(x, y);
    switch (action) {
      case 'till':
        return !plot && this.hooks.canTill(x, y);
      case 'water':
        return !!plot && !plot.wet;
      case 'plant':
        return !!plot && !plot.crop;
      case 'harvest':
        return !!plot?.crop && plot.crop.stage >= CROP_STAGES - 1;
      case 'boost':
        return !!plot?.crop && plot.crop.stage < CROP_STAGES - 1;
    }
  }

  private act(action: Action, x: number, y: number, held: ItemDef | null) {
    const cx = x * TILE + TILE / 2;
    const cy = y * TILE + TILE / 2;
    switch (action) {
      case 'till': {
        this.plots.set(this.key(x, y), { x, y, wet: false, crop: null });
        this.soil.putTileAt(T.soil_dry, x, y);
        burst(this.scene, cx, cy, 0x6a4a32, 5);
        break;
      }
      case 'water': {
        const plot = this.plotAt(x, y)!;
        plot.wet = true;
        this.soil.putTileAt(T.soil_wet, x, y);
        burst(this.scene, cx, cy - 4, 0x6fa8dc, 6, 6);
        break;
      }
      case 'plant': {
        const def = held?.plants ? CROPS[held.plants] : undefined;
        if (!def || !this.hooks.consumeSelected(1)) return;
        const plot = this.plotAt(x, y)!;
        const sprite = this.scene.add
          .image(cx, y * TILE + TILE, 'crop_' + def.id, 0)
          .setOrigin(0.5, 1)
          .setDepth(3);
        plot.crop = { def, stage: 0, progress: 0, sprite };
        this.pop(sprite);
        break;
      }
      case 'harvest': {
        const plot = this.plotAt(x, y)!;
        const crop = plot.crop!;
        const n = Phaser.Math.Between(crop.def.yieldMin, crop.def.yieldMax);
        for (let i = 0; i < n; i++) this.hooks.spawnDrop(cx, cy, crop.def.product, 1);
        const seeds = 1 + (Math.random() < crop.def.extraSeedChance ? 1 : 0);
        for (let i = 0; i < seeds; i++) this.hooks.spawnDrop(cx, cy, crop.def.seed, 1);
        crop.sprite.destroy();
        plot.crop = null;
        burst(this.scene, cx, cy, 0x6fd45a, 6);
        break;
      }
      case 'boost': {
        if (!held?.growStages || !this.hooks.consumeSelected(1)) return;
        const plot = this.plotAt(x, y)!;
        this.advance(plot, held.growStages);
        burst(this.scene, cx, cy - 4, 0x9be36a, 10, 7);
        break;
      }
    }
  }

  private grow(delta: number) {
    for (const plot of this.plots.values()) {
      const c = plot.crop;
      if (!c || c.stage >= CROP_STAGES - 1) continue;
      c.progress += delta * (plot.wet ? 1 : DRY_GROWTH);
      if (c.progress < c.def.stageMs) continue;
      this.advance(plot, 1);
      // 자연 성장으로 한 단계 자라면 흙이 마른다 → 다시 물 줘야 빨리 자람
      plot.wet = false;
      this.soil.putTileAt(T.soil_dry, plot.x, plot.y);
    }
  }

  /** 작물을 n단계 키운다 (최대 수확 단계까지). 비료는 흙을 말리지 않는다 */
  private advance(plot: Plot, n: number) {
    const c = plot.crop!;
    c.stage = Math.min(CROP_STAGES - 1, c.stage + n);
    c.progress = 0;
    c.sprite.setFrame(c.stage);
    this.pop(c.sprite);
    if (c.stage === CROP_STAGES - 1) this.hooks.toast(`${c.def.name} 수확 가능!`);
  }

  private pop(sprite: Phaser.GameObjects.Image) {
    this.scene.tweens.add({ targets: sprite, scaleY: { from: 0.6, to: 1 }, scaleX: { from: 1.2, to: 1 }, duration: 180, ease: 'Back.out' });
  }

  private drawOutline(x: number, y: number, color: number) {
    const g = this.outline.fillStyle(color, 0.9);
    const px = x * TILE;
    const py = y * TILE;
    for (let i = 0; i < TILE; i += 4) {
      g.fillRect(px + i, py, 2, 1);
      g.fillRect(px + i, py + TILE - 1, 2, 1);
      g.fillRect(px, py + i, 1, 2);
      g.fillRect(px + TILE - 1, py + i, 1, 2);
    }
  }

  private key(x: number, y: number) {
    return y * this.soil.layer.width + x;
  }

  private plotAt(x: number, y: number) {
    return this.plots.get(this.key(x, y));
  }
}
