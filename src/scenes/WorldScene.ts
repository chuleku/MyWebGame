import Phaser from 'phaser';
import { STATION_RANGE, TILE, ZOOM } from '../config';
import { HAND } from '../data/items';
import type { Station } from '../data/recipes';
import { FACE_OFFSET, SOLID_INDICES, T, TIER_NAMES, TILE_DEFS, hasFace, type TileDef } from '../data/tiles';
import { DroppedItem } from '../entities/DroppedItem';
import { Player } from '../entities/Player';
import { BuildingSystem } from '../systems/BuildingSystem';
import { FarmingSystem } from '../systems/FarmingSystem';
import { Inventory } from '../systems/Inventory';
import { KeyInput, SLOT_KEYS } from '../systems/KeyInput';
import { MiningSystem } from '../systems/MiningSystem';
import { Settings } from '../systems/Settings';
import { burst } from '../world/effects';
import { generateWorld } from '../world/generateWorld';
import type { UIScene } from './UIScene';

export class WorldScene extends Phaser.Scene {
  player!: Player;
  inventory!: Inventory;
  private floor!: Phaser.Tilemaps.TilemapLayer;
  private walls!: Phaser.Tilemaps.TilemapLayer;
  private faces!: Phaser.Tilemaps.TilemapLayer;
  private mining!: MiningSystem;
  private building!: BuildingSystem;
  private farming!: FarmingSystem;
  private drops: DroppedItem[] = [];
  /** 농사(수확·심기)에 우클릭을 쓴 뒤 버튼을 뗄 때까지 설치를 막는다 */
  private rightLatch = false;

  constructor() {
    super('World');
  }

  create() {
    const world = generateWorld(Math.floor(Math.random() * 1e9));

    // --- 타일맵 (아래→위: 바닥, 경작지, 벽 앞면, 벽) ---
    const map = this.make.tilemap({ tileWidth: TILE, tileHeight: TILE, width: world.width, height: world.height });
    const tileset = map.addTilesetImage('tiles')!;
    this.floor = map.createBlankLayer('floor', tileset)!.setDepth(0);
    const soil = map.createBlankLayer('soil', tileset)!.setDepth(0.2);
    this.faces = map.createBlankLayer('faces', tileset)!.setDepth(0.5);
    this.walls = map.createBlankLayer('walls', tileset)!.setDepth(1);
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        this.floor.putTileAt(world.floor[y][x], x, y);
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
    this.inventory = new Inventory();
    this.inventory.add('pickaxe_wood', 1);

    // --- 채광 ---
    this.mining = new MiningSystem(this, this.walls, {
      onSwing: () => this.player.playSwing(),
      onHit: (tile, def) => burst(this, tile.getCenterX(), tile.getCenterY(), def.color, 2),
      onBreak: (x, y, def) => this.onTileBroken(x, y, def),
      onBlocked: (def) => this.toast(`${def.name}: ${TIER_NAMES[def.tier] ?? '더 좋은'} 곡괭이 이상이 필요합니다`),
    });

    // --- 농사 ---
    this.farming = new FarmingSystem(this, soil, {
      canTill: (x, y) => this.floor.getTileAt(x, y)?.index === T.floor_dirt && !this.walls.getTileAt(x, y),
      spawnDrop: (wx, wy, item, count) => this.drops.push(new DroppedItem(this, wx, wy, item, count)),
      consumeSelected: (n) => this.inventory.consumeSelected(n),
      toast: (msg) => this.toast(msg),
    });

    // --- 블록 설치 ---
    this.building = new BuildingSystem(
      this,
      this.walls,
      (x, y, index) => this.placeTile(x, y, index),
      (x, y) => !this.farming.hasCrop(x, y),
    );

    // --- 입력 ---
    // 키보드는 KeyInput(물리 키 위치 기준) 사용 → 한글 입력 모드에서도 동작
    const offKeys = SLOT_KEYS.map(({ code, slot }) => KeyInput.on(code, () => this.inventory.select(slot)));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      this.inventory.select(this.inventory.selected + Math.sign(dy));
    });
    this.input.mouse?.disableContextMenu();

    if (import.meta.env.DEV) {
      (window as unknown as { __world: WorldScene }).__world = this;
      // F2가 노트북에서 밝기/볼륨 키로 잡히는 경우가 있어 `(숫자 1 왼쪽 키)도 같이 지원
      offKeys.push(KeyInput.on(['F2', 'Backquote'], () => this.giveTestItems()));
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => offKeys.forEach((off) => off()));

    this.scene.launch('UI');
  }

  update(time: number, delta: number) {
    this.player.handleMovement();

    const pointer = this.input.activePointer;
    const aim = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.player.faceToward(aim.x);
    const feet = this.player.feet;

    // 제작 창·가방이 열려 있거나 커서가 핫바 위에 있으면 월드 클릭 무시
    const ui = this.scene.get('UI') as UIScene;
    const mouseFree = !(ui.ready && ui.blocksPointer(pointer));
    const left = mouseFree && pointer.leftButtonDown();
    const right = mouseFree && pointer.rightButtonDown();
    if (!pointer.rightButtonDown()) this.rightLatch = false;

    const held = this.inventory.selectedItem;

    // 채광: 곡괭이 또는 맨손일 때만 (괭이·물뿌리개를 들면 채광 안 함)
    const tool = held?.tool ? (held.tool.type === 'pickaxe' ? held.tool : null) : HAND;
    if (tool) this.mining.update(time, feet, aim, left, tool);
    else this.mining.hide();

    // 농사가 우클릭을 쓰면 버튼을 뗄 때까지 설치 금지 (수확 직후 같은 칸에 블록이 놓이는 것 방지)
    if (this.farming.update(time, delta, feet, aim, left, right && !this.rightLatch, held)) this.rightLatch = true;

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const blocker = new Phaser.Geom.Rectangle(body.x + 0.5, body.y + 0.5, body.width - 1, body.height - 1);
    this.building.update(time, feet, aim, right && !this.rightLatch, held, blocker);

    this.drops = this.drops.filter((d) => !d.step(time, delta, feet, this.inventory));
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
    this.farming.removePlot(x, y); // 빈 경작지 위에 설치하면 경작지는 사라짐
    const tile = this.walls.putTileAt(index, x, y); // 충돌은 setCollision 설정에 따라 자동 적용
    this.refreshFace(x, y);
    this.refreshFace(x, y + 1);
    // 살짝 튀어나오는 연출
    tile.setAlpha(0.4);
    this.tweens.addCounter({ from: 0.4, to: 1, duration: 120, onUpdate: (tw) => tile.setAlpha(tw.getValue() ?? 1) });
    burst(this, x * TILE + TILE / 2, y * TILE + TILE / 2, TILE_DEFS[index].color, 3);
  }

  private onTileBroken(x: number, y: number, def: TileDef) {
    this.refreshFace(x, y);
    this.refreshFace(x, y + 1);
    const cx = x * TILE + TILE / 2;
    const cy = y * TILE + TILE / 2;
    burst(this, cx, cy, def.oreColor ?? def.color, 8);
    if (Settings.shakeIntensity > 0) this.cameras.main.shake(60, Settings.shakeIntensity); // ESC 설정에서 조절
    if (def.drop) {
      const n = Phaser.Math.Between(def.drop.min, def.drop.max);
      for (let i = 0; i < n; i++) this.drops.push(new DroppedItem(this, cx, cy, def.drop.item, 1));
    }
    for (const b of def.bonus ?? []) {
      if (Math.random() < b.chance) this.drops.push(new DroppedItem(this, cx, cy, b.item, 1));
    }
  }

  /** [개발용] 테스트 재료 지급. 핫바가 차 있으면 가방(E)으로 들어간다 */
  private giveTestItems() {
    const items: [string, number][] = [
      ['wood', 20], ['dirt', 20], ['stone', 10], ['ore_copper', 10], ['ore_tin', 5], ['ore_iron', 10],
      ['seed_carrot', 5], ['spore_mushroom', 5], ['fertilizer', 10],
    ];
    let lost = 0;
    for (const [id, n] of items) lost += this.inventory.add(id, n);
    this.toast(lost > 0 ? `[DEV] 재료 지급 — 가방이 가득 차서 ${lost}개는 못 받음` : '[DEV] 테스트 재료 지급 (핫바·가방 E 확인)');
  }

  toast(msg: string) {
    this.game.events.emit('toast', msg);
  }
}
