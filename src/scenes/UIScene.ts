import Phaser from 'phaser';
import { GAME_H, GAME_W, UI_FONT } from '../config';
import { ITEMS } from '../data/items';
import { RECIPES, STATION_NAMES, type Recipe, type Station } from '../data/recipes';
import { checkCraft, craft } from '../systems/Crafting';
import type { Inventory } from '../systems/Inventory';
import { LIGHT_SIZE } from '../world/textures';
import type { WorldScene } from './WorldScene';

const SLOT = 44;
const GAP = 4;
const HOTBAR_W = 10 * SLOT + 9 * GAP;
const HOTBAR_Y = GAME_H - SLOT / 2 - 14;

const CRAFT_W = 500;
const ROW_H = 60;
const ROW_GAP = 6;

const COLOR_OK = '#9cff9c';
const COLOR_BAD = '#ff7070';

const textStyle = (size: number, color = '#fff'): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: UI_FONT,
  fontSize: `${size}px`,
  color,
  stroke: '#000',
  strokeThickness: 3,
});

interface SlotView {
  bg: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  count: Phaser.GameObjects.Text;
}

interface RecipeRow {
  recipe: Recipe;
  bg: Phaser.GameObjects.Rectangle;
  parts: Phaser.GameObjects.GameObject[];
  ingTexts: Phaser.GameObjects.Text[];
  stationText: Phaser.GameObjects.Text;
}

/** 월드 위에 겹치는 HUD: 어둠(조명), 핫바, 제작 창, 안내 문구 */
export class UIScene extends Phaser.Scene {
  /** create가 끝났는지 (WorldScene이 첫 프레임에 참조할 수 있으므로) */
  ready = false;

  private world!: WorldScene;
  private inv!: Inventory;
  private dark!: Phaser.GameObjects.RenderTexture;
  private slots: SlotView[] = [];
  private nameText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;

  private craftPanel!: Phaser.GameObjects.Container;
  private craftRows: RecipeRow[] = [];
  private stationInfo!: Phaser.GameObjects.Text;
  private stations: Set<Station> = new Set(['hand']);

  constructor() {
    super('UI');
  }

  create() {
    this.world = this.scene.get('World') as WorldScene;
    this.inv = this.world.inventory;

    this.dark = this.add.renderTexture(0, 0, GAME_W, GAME_H).setOrigin(0).setDepth(0);

    this.buildHotbar();
    this.buildCraftPanel();

    this.toastText = this.add.text(GAME_W / 2, 90, '', { ...textStyle(20, '#ffe9a8'), strokeThickness: 4 }).setOrigin(0.5).setDepth(50).setAlpha(0);

    const help = ['WASD 이동', '좌클릭 채광', '우클릭 설치', '1~0 / 휠 슬롯', 'C 제작'];
    if (import.meta.env.DEV) help.push('F2 테스트 재료');
    this.add.text(12, 10, help.join('   ·   '), textStyle(14, '#bdb3cc')).setDepth(20);

    const kb = this.input.keyboard!;
    kb.on('keydown-C', () => this.toggleCraft());
    kb.on('keydown-ESC', () => this.toggleCraft(false));

    this.inv.on('changed', this.refresh, this);
    this.game.events.on('toast', this.toast, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.inv.off('changed', this.refresh, this);
      this.game.events.off('toast', this.toast, this);
    });
    this.refresh();
    this.ready = true;
  }

  update() {
    // 플레이어 주변만 밝히는 어둠 레이어
    const cam = this.world.cameras.main;
    const p = this.world.player;
    const sx = (p.x - cam.worldView.x) * cam.zoom;
    const sy = (p.y - cam.worldView.y) * cam.zoom;
    this.dark.clear();
    this.dark.fill(0x07050c, 0.86);
    this.dark.erase('light', sx - LIGHT_SIZE / 2, sy - LIGHT_SIZE / 2);

    // 제작 창이 열려 있으면 근처 제작대가 바뀌었는지 확인
    if (this.craftPanel.visible) {
      const now = this.world.nearbyStations();
      if (now.size !== this.stations.size || [...now].some((s) => !this.stations.has(s))) {
        this.stations = now;
        this.refreshCraft();
      }
    }
  }

  /** 이 포인터 위치에서 월드 클릭(채광/설치)을 막아야 하는지 */
  blocksPointer(p: Phaser.Input.Pointer): boolean {
    if (this.craftPanel.visible) return true;
    const overHotbar = Math.abs(p.x - GAME_W / 2) <= HOTBAR_W / 2 && Math.abs(p.y - HOTBAR_Y) <= SLOT / 2;
    return overHotbar;
  }

  // ---------------- 핫바 ----------------

  private buildHotbar() {
    const n = this.inv.slots.length;
    const x0 = (GAME_W - HOTBAR_W) / 2 + SLOT / 2;
    const y = HOTBAR_Y;

    for (let i = 0; i < n; i++) {
      const x = x0 + i * (SLOT + GAP);
      const bg = this.add.rectangle(x, y, SLOT, SLOT, 0x1b1622, 0.85).setDepth(10);
      const icon = this.add.image(x, y, 'pixel').setScale(2).setDepth(11);
      const count = this.add.text(x + SLOT / 2 - 4, y + SLOT / 2 - 2, '', textStyle(13)).setOrigin(1, 1).setDepth(12);
      this.add
        .text(x - SLOT / 2 + 4, y - SLOT / 2 + 2, String((i + 1) % 10), { fontFamily: UI_FONT, fontSize: '10px', color: '#8a7f99' })
        .setDepth(12);
      bg.setInteractive().on('pointerdown', () => this.inv.select(i));
      this.slots.push({ bg, icon, count });
    }

    this.nameText = this.add.text(GAME_W / 2, y - SLOT / 2 - 10, '', textStyle(15)).setOrigin(0.5, 1).setDepth(12);
  }

  private refresh() {
    this.inv.slots.forEach((s, i) => {
      const v = this.slots[i];
      const sel = i === this.inv.selected;
      v.bg.setStrokeStyle(sel ? 3 : 2, sel ? 0xffd36b : 0x4a3f5a);
      if (s) {
        v.icon.setTexture('item_' + s.id).setVisible(true);
        v.count.setText(s.count > 1 ? String(s.count) : '');
      } else {
        v.icon.setVisible(false);
        v.count.setText('');
      }
    });
    const item = this.inv.selectedItem;
    this.nameText.setText(item ? item.name : '');
    if (this.craftPanel.visible) this.refreshCraft();
  }

  // ---------------- 제작 창 ----------------

  private buildCraftPanel() {
    const H = 64 + RECIPES.length * (ROW_H + ROW_GAP) + 10;
    const panel = this.add.container(GAME_W / 2, GAME_H / 2 - 40).setDepth(30).setVisible(false);
    this.craftPanel = panel;

    // 패널 배경: 클릭이 월드로 새지 않도록 interactive
    const bg = this.add.rectangle(0, 0, CRAFT_W, H, 0x15111c, 0.96).setStrokeStyle(2, 0x5a4a6a).setInteractive();
    const title = this.add.text(-CRAFT_W / 2 + 18, -H / 2 + 14, '제작', textStyle(20, '#ffe9a8'));
    const close = this.add.text(CRAFT_W / 2 - 18, -H / 2 + 16, 'C / ESC 닫기', textStyle(12, '#8a7f99')).setOrigin(1, 0);
    this.stationInfo = this.add.text(-CRAFT_W / 2 + 80, -H / 2 + 19, '', textStyle(13));
    panel.add([bg, title, close, this.stationInfo]);

    RECIPES.forEach((recipe, i) => {
      const y = -H / 2 + 56 + i * (ROW_H + ROW_GAP) + ROW_H / 2;
      const left = -CRAFT_W / 2 + 14;
      const rowBg = this.add
        .rectangle(0, y, CRAFT_W - 28, ROW_H, 0x231c2e)
        .setStrokeStyle(1, 0x3a3048)
        .setInteractive({ useHandCursor: true });
      const icon = this.add.image(left + 30, y, 'item_' + recipe.result.item).setScale(2.5);
      const name = this.add.text(left + 62, y - 22, ITEMS[recipe.result.item].name, textStyle(16));
      const stationText = this.add.text(CRAFT_W / 2 - 26, y, '', textStyle(13)).setOrigin(1, 0.5);

      const parts: Phaser.GameObjects.GameObject[] = [rowBg, icon, name, stationText];
      const ingTexts: Phaser.GameObjects.Text[] = [];
      let x = left + 62;
      for (const ing of recipe.ingredients) {
        const ingIcon = this.add.image(x + 8, y + 12, 'item_' + ing.item).setScale(1.25);
        const t = this.add.text(x + 20, y + 4, '', textStyle(13));
        parts.push(ingIcon, t);
        ingTexts.push(t);
        x += 86;
      }

      rowBg.on('pointerover', () => rowBg.setFillStyle(0x30263f));
      rowBg.on('pointerout', () => rowBg.setFillStyle(0x231c2e));
      rowBg.on('pointerdown', () => this.tryCraft(recipe));

      panel.add(parts);
      this.craftRows.push({ recipe, bg: rowBg, parts, ingTexts, stationText });
    });
  }

  private toggleCraft(open = !this.craftPanel.visible) {
    this.craftPanel.setVisible(open);
    if (open) {
      this.stations = this.world.nearbyStations();
      this.refreshCraft();
    }
  }

  private refreshCraft() {
    const nearBench = this.stations.has('workbench');
    this.stationInfo
      .setText(nearBench ? '작업대 근처' : '작업대 없음 (근처 3칸)')
      .setColor(nearBench ? COLOR_OK : '#8a7f99');

    for (const row of this.craftRows) {
      const { recipe } = row;
      recipe.ingredients.forEach((ing, i) => {
        const have = this.inv.count(ing.item);
        row.ingTexts[i].setText(`${have}/${ing.count}`).setColor(have >= ing.count ? COLOR_OK : COLOR_BAD);
      });
      const stationOk = this.stations.has(recipe.station);
      row.stationText.setText(STATION_NAMES[recipe.station]).setColor(stationOk ? '#bdb3cc' : COLOR_BAD);
      const ok = checkCraft(recipe, this.inv, this.stations) === 'ok';
      for (const p of row.parts) (p as unknown as Phaser.GameObjects.Components.Alpha).setAlpha(ok ? 1 : 0.5);
    }
  }

  private tryCraft(recipe: Recipe) {
    const name = ITEMS[recipe.result.item].name;
    switch (craft(recipe, this.inv, this.stations)) {
      case 'ok':
        this.toast(`${name} 제작 완료!`);
        break;
      case 'no_station':
        this.toast(`${STATION_NAMES[recipe.station]} 근처에서만 만들 수 있습니다`);
        break;
      case 'no_items':
        this.toast('재료가 부족합니다');
        break;
      case 'full':
        this.toast('가방에 빈 칸이 없습니다');
        break;
    }
  }

  private toast(msg: string) {
    this.tweens.killTweensOf(this.toastText);
    this.toastText.setText(msg).setAlpha(1);
    this.tweens.add({ targets: this.toastText, alpha: 0, delay: 1400, duration: 500 });
  }
}
