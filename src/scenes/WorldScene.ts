import Phaser from 'phaser';
import { STATION_RANGE, TILE, ZOOM } from '../config';
import { HAND } from '../data/items';
import type { Station } from '../data/recipes';
import { FACE_OFFSET, SOLID_INDICES, T, TIER_NAMES, TILE_DEFS, hasFace, type TileDef } from '../data/tiles';
import { DroppedItem } from '../entities/DroppedItem';
import { Player, type MoveKeys } from '../entities/Player';
import { BuildingSystem } from '../systems/BuildingSystem';
import { Inventory } from '../systems/Inventory';
import { MiningSystem } from '../systems/MiningSystem';
import { generateWorld } from '../world/generateWorld';
import type { UIScene } from './UIScene';

export class WorldScene extends Phaser.Scene {
  player!: Player;
  inventory!: Inventory;
  private walls!: Phaser.Tilemaps.TilemapLayer;
  private faces!: Phaser.Tilemaps.TilemapLayer;
  private mining!: MiningSystem;
  private building!: BuildingSystem;
  private keys!: MoveKeys;
  private drops: DroppedItem[] = [];

  constructor() {
    super('World');
  }

  create() {
    const world = generateWorld(Math.floor(Math.random() * 1e9));

    // --- 타일맵 ---
    const map = this.make.tilemap({ tileWidth: TILE, tileHeight: TILE, width: world.width, height: world.height });
    const tileset = map.addTilesetImage('tiles')!;
    const floor = map.createBlankLayer('floor', tileset)!.setDepth(0);
    this.faces = map.createBlankLayer('faces', tileset)!.setDepth(0.5);
    this.walls = map.createBlankLayer('walls', tileset)!.setDepth(1);
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        floor.putTileAt(world.floor[y][x], x, y);
        const w = world.wall[y][x];
        if (w >= 0) this.walls.putTileAt(w, x, y);
      }
    }
    for (let y = 1; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) this.refreshFace(x, y);
    }
    this.walls.setCollision(SOLID_INDICES);

    // --- 플레이어 & 카메라 ---
    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    this.player = new Player(this, world.spawn.x, world.spawn.y);
    this.physics.add.collider(this.player, this.walls);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    cam.setZoom(ZOOM);
    cam.startFollow(this.player, true, 0.2, 0.2);

    // --- 인벤토리 ---
    this.inventory = new Inventory(10);
    this.inventory.add('pickaxe_wood', 1);

    // --- 채광 ---
    this.mining = new MiningSystem(this, this.walls, {
      onSwing: () => this.player.playSwing(),
      onHit: (tile, def) => this.debris(tile.getCenterX(), tile.getCenterY(), def.color, 2),
      onBreak: (x, y, def) => this.onTileBroken(x, y, def),
      onBlocked: (def) => this.toast(`${def.name}: ${TIER_NAMES[def.tier] ?? '더 좋은'} 곡괭이 이상이 필요합니다`),
    });

    // --- 블록 설치 ---
    this.building = new BuildingSystem(this, this.walls, (x, y, index) => this.placeTile(x, y, index));

    // --- 입력 ---
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D') as MoveKeys;
    kb.on('keydown', (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '9') this.inventory.select(Number(e.key) - 1);
      else if (e.key === '0') this.inventory.select(9);
    });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      this.inventory.select(this.inventory.selected + Math.sign(dy));
    });
    this.input.mouse?.disableContextMenu();

    if (import.meta.env.DEV) {
      (window as unknown as { __world: WorldScene }).__world = this;
      kb.on('keydown-F2', () => {
        this.inventory.add('dirt', 20);
        this.inventory.add('stone', 10);
        this.inventory.add('ore_copper', 10);
        this.inventory.add('ore_tin', 5);
        this.inventory.add('ore_iron', 10);
        this.toast('[DEV] 테스트 재료 지급');
      });
    }

    this.scene.launch('UI');
  }

  update(time: number, delta: number) {
    this.player.handleMovement(this.keys);

    const pointer = this.input.activePointer;
    const aim = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.player.faceToward(aim.x);

    // 제작 창이 열려 있거나 커서가 핫바 위에 있으면 월드 클릭 무시
    const ui = this.scene.get('UI') as UIScene;
    const mouseFree = !(ui.ready && ui.blocksPointer(pointer));

    const held = this.inventory.selectedItem;
    const tool = held?.tool?.type === 'pickaxe' ? held.tool : HAND;
    this.mining.update(time, this.player.feet, aim, mouseFree && pointer.leftButtonDown(), tool);

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const blocker = new Phaser.Geom.Rectangle(body.x + 0.5, body.y + 0.5, body.width - 1, body.height - 1);
    this.building.update(time, this.player.feet, aim, mouseFree && pointer.rightButtonDown(), held, blocker);

    const target = this.player.feet;
    this.drops = this.drops.filter((d) => !d.step(time, delta, target, this.inventory));
  }

  /** 플레이어 근처(STATION_RANGE칸)에 있는 제작대 종류. 'hand'는 항상 포함 */
  nearbyStations(): Set<Station> {
    const set = new Set<Station>(['hand']);
    const f = this.player.feet;
    const px = Math.floor(f.x / TILE);
    const py = Math.floor(f.y / TILE);
    for (let y = py - STATION_RANGE; y <= py + STATION_RANGE; y++) {
      for (let x = px - STATION_RANGE; x <= px + STATION_RANGE; x++) {
        if (this.walls.getTileAt(x, y)?.index === T.workbench) set.add('workbench');
      }
    }
    return set;
  }

  /** (x, y)가 빈 칸이고 바로 위가 (앞면이 있는) 벽이면 그 벽의 앞면을 그린다 */
  private refreshFace(x: number, y: number) {
    const above = this.walls.getTileAt(x, y - 1);
    if (above && hasFace(TILE_DEFS[above.index]) && !this.walls.getTileAt(x, y)) {
      this.faces.putTileAt(FACE_OFFSET + above.index, x, y);
    } else {
      this.faces.removeTileAt(x, y);
    }
  }

  private placeTile(x: number, y: number, index: number) {
    if (!this.inventory.consumeSelected(1)) return;
    const tile = this.walls.putTileAt(index, x, y); // 충돌은 setCollision 설정에 따라 자동 적용
    this.refreshFace(x, y);
    this.refreshFace(x, y + 1);
    // 살짝 튀어나오는 연출
    tile.setAlpha(0.4);
    this.tweens.addCounter({ from: 0.4, to: 1, duration: 120, onUpdate: (tw) => tile.setAlpha(tw.getValue() ?? 1) });
    this.debris(x * TILE + TILE / 2, y * TILE + TILE / 2, TILE_DEFS[index].color, 3);
  }

  private onTileBroken(x: number, y: number, def: TileDef) {
    this.refreshFace(x, y);
    this.refreshFace(x, y + 1);
    const cx = x * TILE + TILE / 2;
    const cy = y * TILE + TILE / 2;
    this.debris(cx, cy, def.oreColor ?? def.color, 8);
    this.cameras.main.shake(60, 0.0015);
    if (def.drop) {
      const n = Phaser.Math.Between(def.drop.min, def.drop.max);
      for (let i = 0; i < n; i++) this.drops.push(new DroppedItem(this, cx, cy, def.drop.item, 1));
    }
  }

  private debris(x: number, y: number, color: number, n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.add.image(x, y, 'pixel').setTint(color).setDepth(9);
      const a = Math.random() * Math.PI * 2;
      const d = 5 + Math.random() * 9;
      this.tweens.add({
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

  toast(msg: string) {
    this.game.events.emit('toast', msg);
  }
}
