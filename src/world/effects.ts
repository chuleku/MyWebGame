import Phaser from 'phaser';

/** 작은 픽셀 파편이 사방으로 튀는 연출 (채광·설치·경작·물주기 공용) */
export function burst(scene: Phaser.Scene, x: number, y: number, color: number, n: number, spread = 9) {
  for (let i = 0; i < n; i++) {
    const p = scene.add.image(x, y, 'pixel').setTint(color).setDepth(9);
    const a = Math.random() * Math.PI * 2;
    const d = 5 + Math.random() * spread;
    scene.tweens.add({
      targets: p,
      x: x + Math.cos(a) * d,
      y: y + Math.sin(a) * d - 3,
      alpha: 0,
      duration: 250 + Math.random() * 200,
      ease: 'Quad.out',
      onComplete: () => p.destroy(),
    });
  }
}
