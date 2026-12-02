import Phaser from 'phaser';
import { MINING_REACH, TILE } from '../config';
import type { ToolStats } from '../data/items';
import { TILE_DEFS, type TileDef } from '../data/tiles';

export interface MiningCallbacks {
  /** 휘두를 때마다 (애니메이션용) */
  onSwing(): void;
  /** 맞췄지만 아직 안 부서짐 (또는 등급 부족으로 튕김) */
  onHit(tile: Phaser.Tilemaps.Tile, def: TileDef): void;
  onBreak(tileX: number, tileY: number, def: TileDef): void;
  /** 곡괭이 등급 부족 — 같은 타일에 대해 한 번만 호출 */
  onBlocked(def: TileDef): void;
}

type Point = { x: number; y: number };

/**
 * 마우스 방향으로 사거리 안의 첫 번째 벽을 조준하고,
 * 버튼을 누르고 있는 동안 쿨다운마다 데미지를 준다.
 * 조준 대상이 바뀌면 누적 데미지는 초기화된다.
 */
export class MiningSystem {
  private highlight: Phaser.GameObjects.Graphics;
  private crack: Phaser.GameObjects.Sprite;
  private targetKey = -1;
  private damage = 0;
  private nextSwingAt = 0;
  private blockedKey = -1;

  constructor(
    private scene: Phaser.Scene,
    private walls: Phaser.Tilemaps.TilemapLayer,
    private cb: MiningCallbacks,
  ) {
    this.highlight = scene.add.graphics().setDepth(8);
    this.crack = scene.add.sprite(0, 0, 'cracks', 0).setOrigin(0).setDepth(7).setVisible(false);
  }

  update(time: number, from: Point, toward: Point, active: boolean, tool: ToolStats) {
    this.highlight.clear();
    const tile = this.findTarget(from, toward);
    if (!tile) {
      this.resetTarget();
      return;
    }

    const def = TILE_DEFS[tile.index];
    const key = tile.y * this.walls.layer.width + tile.x;
    if (key !== this.targetKey) {
      this.resetTarget();
      this.targetKey = key;
    }

    const canMine = def.tier <= tool.tier;
    this.highlight
      .lineStyle(1, canMine ? 0xffffff : 0xff5a5a, 0.8)
      .strokeRect(tile.pixelX + 0.5, tile.pixelY + 0.5, TILE - 1, TILE - 1);

    if (!active || time < this.nextSwingAt) return;
    this.nextSwingAt = time + tool.cooldownMs;
    this.cb.onSwing();

    if (!canMine) {
      if (this.blockedKey !== key) {
        this.blockedKey = key;
        this.cb.onBlocked(def);
      }
      this.cb.onHit(tile, def);
      return;
    }

    this.damage += tool.damage;
    if (this.damage >= def.hp) {
      const { x, y } = tile;
      this.walls.removeTileAt(x, y);
      this.resetTarget();
      this.cb.onBreak(x, y, def);
    } else {
      this.showCrack(tile, def);
      this.cb.onHit(tile, def);
    }
  }

  /** 곡괭이가 아닌 도구를 들었을 때: 조준 표시와 누적 데미지 해제 */
  hide() {
    this.highlight.clear();
    this.resetTarget();
  }

  private findTarget(from: Point, toward: Point): Phaser.Tilemaps.Tile | null {
    const dx = toward.x - from.x;
    const dy = toward.y - from.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return null;
    const ux = dx / len;
    const uy = dy / len;
    for (let s = 2; s <= MINING_REACH; s += 2) {
      const t = this.walls.getTileAtWorldXY(from.x + ux * s, from.y + uy * s);
      if (t) return t;
    }
    return null;
  }

  private showCrack(tile: Phaser.Tilemaps.Tile, def: TileDef) {
    const frame = Math.min(3, Math.floor((this.damage / def.hp) * 4));
    this.crack.setFrame(frame).setPosition(tile.pixelX, tile.pixelY).setVisible(true);
    this.scene.tweens.add({
      targets: this.crack,
      x: tile.pixelX + (Math.random() < 0.5 ? -1 : 1),
      duration: 40,
      yoyo: true,
    });
  }

  private resetTarget() {
    this.targetKey = -1;
    this.damage = 0;
    this.crack.setVisible(false);
  }
}
