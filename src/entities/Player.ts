import Phaser from 'phaser';
import { PLAYER_SPEED } from '../config';
import { KeyInput } from '../systems/KeyInput';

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

  /** 몸 중심 (무기 휘두르기 기준점) */
  get center() {
    return { x: this.x, y: this.y + 1 };
  }

  handleMovement() {
    const k = KeyInput;
    let vx = 0;
    let vy = 0;
    if (k.isDown('KeyA') || k.isDown('ArrowLeft')) vx -= 1;
    if (k.isDown('KeyD') || k.isDown('ArrowRight')) vx += 1;
    if (k.isDown('KeyW') || k.isDown('ArrowUp')) vy -= 1;
    if (k.isDown('KeyS') || k.isDown('ArrowDown')) vy += 1;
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
