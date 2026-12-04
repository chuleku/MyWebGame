import Phaser from 'phaser';
import type { ItemDef, ToolStats } from '../data/items';

type Point = { x: number; y: number };

/** 무기에 맞을 수 있는 대상 (허수아비, 나중에 몬스터) */
export interface HitTarget {
  x: number;
  y: number;
  /** dirX/dirY = 공격 방향 단위 벡터 (넉백 등에 사용) */
  hit(damage: number, dirX: number, dirY: number): void;
}

export interface CombatHooks {
  /** (x, y) 반경 r 안의 공격 가능한 대상 목록 */
  targetsNear(x: number, y: number, r: number): HitTarget[];
  onSwing(): void;
}

/** 휘두르는 부채꼴의 반각 (라디안). 조준 방향 ±이 각도 안에 있어야 맞는다 */
const HALF_ARC = Phaser.Math.DegToRad(70);
/** 판정은 휘두르기 시작 후 이 시간 뒤 (칼이 반쯤 지나갈 때) */
const HIT_DELAY = 50;
/** 아이콘의 칼끝 방향(오른쪽 위 = -45°)을 0°로 맞추기 위한 보정 */
const ICON_ANGLE = Phaser.Math.DegToRad(-45);

/**
 * 검을 들고 좌클릭(누르고 있으면 연속)하면 마우스 방향으로 부채꼴 베기.
 * - 칼 스프라이트가 -70° → +70°로 돌아가고, 하얀 궤적이 남는다.
 * - 한 번 휘두를 때 같은 대상은 한 번만 맞는다.
 */
export class CombatSystem {
  private nextSwingAt = 0;
  private blade: Phaser.GameObjects.Image;
  private trail: Phaser.GameObjects.Graphics;

  constructor(
    private scene: Phaser.Scene,
    private hooks: CombatHooks,
  ) {
    this.blade = scene.add.image(0, 0, 'pixel').setOrigin(0.2, 0.8).setDepth(11).setVisible(false);
    this.trail = scene.add.graphics().setDepth(11);
  }

  get swinging() {
    return this.blade.visible;
  }

  /** held가 검일 때만 공격. 그 외 아이템이면 아무것도 안 함 */
  update(time: number, from: Point, aim: Point, active: boolean, held: ItemDef | null) {
    // 휘두르는 중이면 칼이 플레이어를 따라다니게
    if (this.blade.visible) this.blade.setPosition(from.x, from.y);
    const stats = held?.tool;
    if (!held || stats?.type !== 'sword' || !active || time < this.nextSwingAt) return;
    this.nextSwingAt = time + stats.cooldownMs;
    this.swing(from, Math.atan2(aim.y - from.y, aim.x - from.x), held, stats);
  }

  private swing(from: Point, angle: number, weapon: ItemDef, stats: ToolStats) {
    const reach = stats.reach ?? 22;
    const duration = Math.min(160, stats.cooldownMs * 0.5);
    this.hooks.onSwing();

    // 칼: 조준 방향 -70° → +70° 회전 (왼쪽을 볼 땐 반대로 휘둘러 자연스럽게)
    const dir = Math.cos(angle) < 0 ? -1 : 1;
    const start = angle - HALF_ARC * dir;
    const end = angle + HALF_ARC * dir;
    this.scene.tweens.killTweensOf(this.blade);
    this.blade
      .setTexture('item_' + weapon.id)
      .setPosition(from.x, from.y)
      .setRotation(start - ICON_ANGLE)
      .setAlpha(1)
      .setVisible(true);
    this.scene.tweens.add({
      targets: this.blade,
      rotation: end - ICON_ANGLE,
      duration,
      ease: 'Cubic.out',
      onComplete: () => this.blade.setVisible(false),
    });

    // 하얀 베기 궤적
    this.scene.tweens.killTweensOf(this.trail);
    this.trail.clear().setAlpha(0.8);
    this.trail.lineStyle(3, 0xffffff, 0.5).beginPath();
    this.trail.arc(from.x, from.y, reach * 0.75, angle - HALF_ARC, angle + HALF_ARC).strokePath();
    this.trail.lineStyle(1, 0xffffff, 0.9).beginPath();
    this.trail.arc(from.x, from.y, reach * 0.95, angle - HALF_ARC * 0.8, angle + HALF_ARC * 0.8).strokePath();
    this.scene.tweens.add({ targets: this.trail, alpha: 0, duration: 180, delay: 40 });

    // 판정
    this.scene.time.delayedCall(HIT_DELAY, () => {
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      for (const t of this.hooks.targetsNear(from.x, from.y, reach + 8)) {
        const dist = Math.hypot(t.x - from.x, t.y - from.y);
        const diff = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(t.y - from.y, t.x - from.x) - angle));
        // 바로 붙어 있는 대상은 각도와 상관없이 맞힘
        if (dist <= reach + 8 && (diff <= HALF_ARC || dist < 8)) t.hit(stats.damage, dx, dy);
      }
    });
  }
}
