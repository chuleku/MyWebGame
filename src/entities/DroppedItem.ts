import Phaser from 'phaser';
import type { Inventory } from '../systems/Inventory';

const PICKUP_DELAY = 300;
const MAGNET_RANGE = 28;
const PICKUP_RANGE = 6;

/** 바닥에 떨어진 아이템. 튀어나왔다가 플레이어가 가까이 오면 빨려 들어간다. */
export class DroppedItem extends Phaser.GameObjects.Image {
  private baseX: number;
  private baseY: number;
  private vx: number;
  private vy: number;
  private age = 0;
  private retryAt = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, readonly itemId: string, public count: number) {
    super(scene, x, y, 'item_' + itemId);
    scene.add.existing(this);
    this.setScale(0.6).setDepth(5);
    this.baseX = x;
    this.baseY = y;
    const a = Math.random() * Math.PI * 2;
    const sp = 30 + Math.random() * 30;
    this.vx = Math.cos(a) * sp;
    this.vy = Math.sin(a) * sp;
  }

  /** 수집되어 사라졌으면 true */
  step(time: number, delta: number, target: { x: number; y: number }, inventory: Inventory): boolean {
    const dt = delta / 1000;
    this.age += delta;

    // 튀어나오는 초기 움직임
    this.baseX += this.vx * dt;
    this.baseY += this.vy * dt;
    const damp = Math.pow(0.02, dt);
    this.vx *= damp;
    this.vy *= damp;

    const dx = target.x - this.baseX;
    const dy = target.y - this.baseY;
    const dist = Math.hypot(dx, dy);

    if (this.age > PICKUP_DELAY && time >= this.retryAt && dist < MAGNET_RANGE) {
      if (dist < PICKUP_RANGE) {
        this.count = inventory.add(this.itemId, this.count);
        if (this.count <= 0) {
          this.destroy();
          return true;
        }
        this.retryAt = time + 1500; // 가방이 가득 참 → 잠시 후 재시도
      } else {
        const speed = 60 + (MAGNET_RANGE - dist) * 6;
        this.baseX += (dx / dist) * speed * dt;
        this.baseY += (dy / dist) * speed * dt;
      }
    }

    this.setPosition(this.baseX, this.baseY + Math.sin(this.age / 180) * 1.2);
    return false;
  }
}
