import Phaser from 'phaser';
import { createTextures } from '../world/textures';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    createTextures(this);
    this.scene.start('World');
  }
}
