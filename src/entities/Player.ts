import Phaser from 'phaser';
import { PLAYER_SPEED } from '../config';

export type MoveKeys = Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>;

export class Player extends Phaser.Physics.Arcade.Sprite {
  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'player');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(10);
    const body = this.body as Phaser.Physics.Arcade.Body;
    // 발밑만 충돌 → 1칸 통로도 지나갈 수 있음
    body.setSize(8, 6).setOffset(4, 10);
    body.setCollideWorldBounds(true);
  }

  /** 발 위치 (채광 조준 기준점) */
  get feet() {
    const b = this.body as Phaser.Physics.Arcade.Body;
    return { x: b.center.x, y: b.center.y - 2 };
  }

  handleMovement(keys: MoveKeys) {
    let vx = 0;
    let vy = 0;
    if (keys.A.isDown) vx -= 1;
    if (keys.D.isDown) vx += 1;
    if (keys.W.isDown) vy -= 1;
    if (keys.S.isDown) vy += 1;
    const len = Math.hypot(vx, vy) || 1;
    this.setVelocity((vx / len) * PLAYER_SPEED, (vy / len) * PLAYER_SPEED);
  }

  faceToward(worldX: number) {
    this.setFlipX(worldX < this.x);
  }

  playSwing() {
    this.scene.tweens.killTweensOf(this);
    this.setScale(1);
    this.scene.tweens.add({ targets: this, scaleX: 1.12, scaleY: 0.86, duration: 60, yoyo: true });
  }
}
