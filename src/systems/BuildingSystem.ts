import Phaser from 'phaser';
import { PLACE_COOLDOWN, PLACE_REACH, TILE } from '../config';
import type { ItemDef } from '../data/items';
import { T } from '../data/tiles';

type Point = { x: number; y: number };

/**
 * 블록 아이템을 들고 있으면 커서 칸에 반투명 미리보기를 띄우고,
 * 우클릭(누르고 있기)으로 벽을 설치한다.
 * 실제 타일 배치·아이템 소모는 onPlace 콜백이 처리한다.
 */
export class BuildingSystem {
  private ghost: Phaser.GameObjects.Image;
  private nextPlaceAt = 0;

  constructor(
    scene: Phaser.Scene,
    private walls: Phaser.Tilemaps.TilemapLayer,
    private onPlace: (tileX: number, tileY: number, tileIndex: number) => void,
    /** 다른 시스템이 칸을 쓰고 있으면 false (예: 작물이 자라는 칸) */
    private isFree: (tileX: number, tileY: number) => boolean = () => true,
  ) {
    this.ghost = scene.add.image(0, 0, 'tiles', 0).setOrigin(0).setDepth(8).setAlpha(0.45).setVisible(false);
    this.outline = scene.add.graphics().setDepth(8);
  }

  private outline: Phaser.GameObjects.Graphics;

  update(time: number, from: Point, aim: Point, active: boolean, item: ItemDef | null, blocker: Phaser.Geom.Rectangle) {
    this.outline.clear();
    if (!item?.places) {
      this.ghost.setVisible(false);
      return;
    }
    const tileIndex = T[item.places];
    const tx = Math.floor(aim.x / TILE);
    const ty = Math.floor(aim.y / TILE);
    const ok = this.canPlace(tx, ty, from, blocker);

    this.ghost
      .setFrame(tileIndex)
      .setPosition(tx * TILE, ty * TILE)
      .setTint(ok ? 0xffffff : 0xff5050)
      .setVisible(true);
    this.drawDashedRect(tx * TILE, ty * TILE, ok ? 0x9cff9c : 0xff5050);

    if (ok && active && time >= this.nextPlaceAt) {
      this.nextPlaceAt = time + PLACE_COOLDOWN;
      this.onPlace(tx, ty, tileIndex);
    }
  }

  /** 2px 칠하고 2px 비우는 점선 테두리 */
  private drawDashedRect(x: number, y: number, color: number) {
    const g = this.outline.fillStyle(color, 0.9);
    for (let i = 0; i < TILE; i += 4) {
      g.fillRect(x + i, y, 2, 1);
      g.fillRect(x + i, y + TILE - 1, 2, 1);
      g.fillRect(x, y + i, 1, 2);
      g.fillRect(x + TILE - 1, y + i, 1, 2);
    }
  }

  private canPlace(tx: number, ty: number, from: Point, blocker: Phaser.Geom.Rectangle): boolean {
    const layer = this.walls.layer;
    // 맵 가장자리 2칸은 기반암 영역
    if (tx < 2 || ty < 2 || tx >= layer.width - 2 || ty >= layer.height - 2) return false;
    if (this.walls.getTileAt(tx, ty) || !this.isFree(tx, ty)) return false;
    const cx = tx * TILE + TILE / 2;
    const cy = ty * TILE + TILE / 2;
    if (Math.hypot(cx - from.x, cy - from.y) > PLACE_REACH) return false;
    // 플레이어 몸과 겹치는 칸에는 설치 불가 (끼임 방지)
    const cell = new Phaser.Geom.Rectangle(tx * TILE, ty * TILE, TILE, TILE);
    return !Phaser.Geom.Intersects.RectangleToRectangle(cell, blocker);
  }
}
