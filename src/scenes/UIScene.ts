import Phaser from 'phaser';
import { GAME_H, GAME_W, UI_FONT } from '../config';
import { ITEMS } from '../data/items';
import { RECIPES, STATION_NAMES, type Recipe, type Station } from '../data/recipes';
import { checkCraft, craft } from '../systems/Crafting';
import { HOTBAR_SIZE, type Inventory } from '../systems/Inventory';
import { KeyInput } from '../systems/KeyInput';
import { SHAKE_LEVELS, Settings } from '../systems/Settings';
import { LIGHT_SIZE } from '../world/textures';
import type { WorldScene } from './WorldScene';

const SLOT = 44;
const GAP = 4;
const HOTBAR_W = HOTBAR_SIZE * SLOT + (HOTBAR_SIZE - 1) * GAP;
const HOTBAR_Y = GAME_H - SLOT / 2 - 14;
/** 가방 첫 줄(핫바 바로 위 줄)의 y */
const BAG_Y0 = HOTBAR_Y - 84;
const BAG_ROW_STEP = SLOT + GAP;

/** 제작 창 한 열의 너비 */
const CRAFT_W = 470;
const CRAFT_COLS = 2;
const ROW_H = 52;
const ROW_GAP = 4;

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

  private bagPanel!: Phaser.GameObjects.Container;
  /** 가방이 열린 상태에서 옮기려고 집은 칸 */
  private picked: number | null = null;

  /** 칸에 마우스를 올리면 뜨는 아이템 이름 */
  private tooltip!: Phaser.GameObjects.Text;

  private craftPanel!: Phaser.GameObjects.Container;
  private craftRows: RecipeRow[] = [];
  private stationInfo!: Phaser.GameObjects.Text;
  private stations: Set<Station> = new Set(['hand']);

  private settingsPanel!: Phaser.GameObjects.Container;
  private shakeButtons: { bg: Phaser.GameObjects.Rectangle; text: Phaser.GameObjects.Text }[] = [];

  constructor() {
    super('UI');
  }

  create() {
    this.world = this.scene.get('World') as WorldScene;
    this.inv = this.world.inventory;

    this.dark = this.add.renderTexture(0, 0, GAME_W, GAME_H).setOrigin(0).setDepth(0);

    this.buildHotbar();
    this.buildBag();
    this.buildCraftPanel();
    this.buildSettingsPanel();

    this.toastText = this.add.text(GAME_W / 2, 44, '', { ...textStyle(20, '#ffe9a8'), strokeThickness: 4 }).setOrigin(0.5).setDepth(50).setAlpha(0);

    const help = ['WASD 이동', '좌클릭 채광·공격·도구', '우클릭 설치·심기·수확', '1~0 / 휠 슬롯', 'E 가방', 'C 제작', 'ESC 설정·닫기'];
    if (import.meta.env.DEV) help.push('F2 또는 ` 테스트 재료');
    this.add.text(12, 10, help.join('   ·   '), textStyle(14, '#bdb3cc')).setDepth(20);

    this.tooltip = this.add.text(0, 0, '', { ...textStyle(14), backgroundColor: '#15111ccc', padding: { x: 6, y: 3 } })
      .setOrigin(0.5, 1)
      .setDepth(60)
      .setVisible(false);

    const offKeys = [
      KeyInput.on('KeyC', () => !this.settingsPanel.visible && this.toggleCraft()),
      KeyInput.on('KeyE', () => !this.settingsPanel.visible && this.toggleBag()),
      // ESC: 열린 창이 있으면 닫고, 아무것도 없으면 설정 창 열기/닫기
      KeyInput.on('Escape', () => {
        if (this.craftPanel.visible || this.bagPanel.visible) {
          this.toggleCraft(false);
          this.toggleBag(false);
        } else {
          this.toggleSettings();
        }
      }),
    ];

    this.inv.on('changed', this.refresh, this);
    this.game.events.on('toast', this.toast, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offKeys.forEach((off) => off());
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
    if (this.craftPanel.visible || this.bagPanel.visible || this.settingsPanel.visible) return true;
    const overHotbar = Math.abs(p.x - GAME_W / 2) <= HOTBAR_W / 2 && Math.abs(p.y - HOTBAR_Y) <= SLOT / 2;
    return overHotbar;
  }

  // ---------------- 핫바 ----------------

  /** 인벤토리 칸 하나의 UI. this.slots[i]가 inventory.slots[i]에 대응 */
  private makeSlot(i: number, x: number, y: number, label?: string): SlotView {
    const bg = this.add.rectangle(x, y, SLOT, SLOT, 0x1b1622, 0.85).setDepth(10);
    const icon = this.add.image(x, y, 'pixel').setScale(2).setDepth(11);
    const count = this.add.text(x + SLOT / 2 - 4, y + SLOT / 2 - 2, '', textStyle(13)).setOrigin(1, 1).setDepth(12);
    bg.setInteractive().on('pointerdown', () => this.onSlotClick(i));
    bg.on('pointerover', () => {
      const s = this.inv.slots[i];
      if (s) this.tooltip.setText(ITEMS[s.id].name).setPosition(x, y - SLOT / 2 - 4).setVisible(true);
    });
    bg.on('pointerout', () => this.tooltip.setVisible(false));
    const view: SlotView = { bg, icon, count };
    this.slots[i] = view;
    if (label) {
      this.add.text(x - SLOT / 2 + 4, y - SLOT / 2 + 2, label, { fontFamily: UI_FONT, fontSize: '10px', color: '#8a7f99' }).setDepth(12);
    }
    return view;
  }

  private buildHotbar() {
    const x0 = (GAME_W - HOTBAR_W) / 2 + SLOT / 2;
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      this.makeSlot(i, x0 + i * (SLOT + GAP), HOTBAR_Y, String((i + 1) % 10));
    }
    this.nameText = this.add.text(GAME_W / 2, HOTBAR_Y - SLOT / 2 - 10, '', textStyle(15)).setOrigin(0.5, 1).setDepth(12);
  }

  /** 가방: 핫바 위에 HOTBAR_SIZE칸씩 줄을 쌓는다. E로 열고 닫음 */
  private buildBag() {
    const panel = this.add.container(0, 0).setDepth(10).setVisible(false);
    this.bagPanel = panel;
    const rows = Math.ceil((this.inv.slots.length - HOTBAR_SIZE) / HOTBAR_SIZE);
    const x0 = (GAME_W - HOTBAR_W) / 2 + SLOT / 2;
    const top = BAG_Y0 - (rows - 1) * BAG_ROW_STEP - SLOT / 2 - 34;
    const bottom = BAG_Y0 + SLOT / 2 + 10;
    const bg = this.add
      .rectangle(GAME_W / 2, (top + bottom) / 2, HOTBAR_W + 24, bottom - top, 0x15111c, 0.96)
      .setStrokeStyle(2, 0x5a4a6a)
      .setInteractive();
    const title = this.add.text(GAME_W / 2 - HOTBAR_W / 2, top + 8, '가방', textStyle(16, '#ffe9a8'));
    const hint = this.add
      .text(GAME_W / 2 + HOTBAR_W / 2, top + 11, '칸 클릭 → 다른 칸 클릭으로 옮기기 · E 닫기', textStyle(12, '#8a7f99'))
      .setOrigin(1, 0);
    panel.add([bg, title, hint]);

    for (let i = HOTBAR_SIZE; i < this.inv.slots.length; i++) {
      const r = Math.floor((i - HOTBAR_SIZE) / HOTBAR_SIZE);
      const c = (i - HOTBAR_SIZE) % HOTBAR_SIZE;
      const v = this.makeSlot(i, x0 + c * (SLOT + GAP), BAG_Y0 - r * BAG_ROW_STEP);
      panel.add([v.bg, v.icon, v.count]);
    }
  }

  private toggleBag(open = !this.bagPanel.visible) {
    this.bagPanel.setVisible(open);
    this.picked = null;
    this.nameText.setVisible(!open);
    this.refresh();
  }

  private onSlotClick(i: number) {
    if (!this.bagPanel.visible) {
      if (i < HOTBAR_SIZE) this.inv.select(i);
      return;
    }
    // 가방이 열려 있으면 집기 → 놓기(교환)
    if (this.picked === null) {
      if (this.inv.slots[i]) this.picked = i;
    } else {
      const from = this.picked;
      this.picked = null;
      this.inv.swap(from, i);
    }
    this.refresh();
  }

  private refresh() {
    this.inv.slots.forEach((s, i) => {
      const v = this.slots[i];
      const sel = i === this.inv.selected;
      const picked = i === this.picked;
      v.bg.setStrokeStyle(picked || sel ? 3 : 2, picked ? 0x7fd3ff : sel ? 0xffd36b : 0x4a3f5a);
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

  // ---------------- 설정 창 (ESC) ----------------

  private buildSettingsPanel() {
    const W = 420;
    const H = 190;
    const panel = this.add.container(GAME_W / 2, GAME_H / 2 - 40).setDepth(40).setVisible(false);
    this.settingsPanel = panel;

    const dim = this.add.rectangle(0, 40, GAME_W, GAME_H, 0x000000, 0.45).setInteractive(); // 뒤쪽 클릭 차단
    const bg = this.add.rectangle(0, 0, W, H, 0x15111c, 0.97).setStrokeStyle(2, 0x5a4a6a).setInteractive();
    const title = this.add.text(-W / 2 + 18, -H / 2 + 14, '설정', textStyle(20, '#ffe9a8'));
    const hint = this.add.text(W / 2 - 18, -H / 2 + 18, 'ESC 닫기', textStyle(12, '#8a7f99')).setOrigin(1, 0);
    const label = this.add.text(-W / 2 + 18, -12, '화면 흔들림', textStyle(15)).setOrigin(0, 0.5);
    panel.add([dim, bg, title, hint, label]);

    const btnW = 76;
    SHAKE_LEVELS.forEach((lvl, i) => {
      const x = -W / 2 + 160 + i * (btnW + 8) + btnW / 2;
      const b = this.add.rectangle(x, -12, btnW, 34, 0x231c2e).setInteractive({ useHandCursor: true });
      const t = this.add.text(x, -12, lvl.label, textStyle(14)).setOrigin(0.5);
      b.on('pointerdown', () => {
        Settings.set('shake', i);
        this.refreshSettings();
        if (lvl.intensity > 0) this.world.cameras.main.shake(120, lvl.intensity); // 미리보기
      });
      panel.add([b, t]);
      this.shakeButtons.push({ bg: b, text: t });
    });

    const resume = this.add.rectangle(0, H / 2 - 36, 160, 36, 0x2f2640).setStrokeStyle(1, 0x5a4a6a).setInteractive({ useHandCursor: true });
    const resumeText = this.add.text(0, H / 2 - 36, '계속하기', textStyle(15)).setOrigin(0.5);
    resume.on('pointerover', () => resume.setFillStyle(0x3b3050));
    resume.on('pointerout', () => resume.setFillStyle(0x2f2640));
    resume.on('pointerdown', () => this.toggleSettings(false));
    panel.add([resume, resumeText]);
  }

  private toggleSettings(open = !this.settingsPanel.visible) {
    this.settingsPanel.setVisible(open);
    if (open) this.refreshSettings();
  }

  private refreshSettings() {
    this.shakeButtons.forEach(({ bg, text }, i) => {
      const on = i === Settings.data.shake;
      bg.setFillStyle(on ? 0x4a3a1a : 0x231c2e).setStrokeStyle(on ? 2 : 1, on ? 0xffd36b : 0x3a3048);
      text.setColor(on ? '#ffe9a8' : '#bdb3cc');
    });
  }

  // ---------------- 제작 창 ----------------

  private buildCraftPanel() {
    // 레시피가 늘어 한 줄로는 화면을 넘으므로 2열 배치 (위→아래, 왼쪽 열 먼저)
    const perCol = Math.ceil(RECIPES.length / CRAFT_COLS);
    const W = CRAFT_COLS * CRAFT_W + 14;
    const H = 64 + perCol * (ROW_H + ROW_GAP) + 10;
    const panel = this.add.container(GAME_W / 2, 66 + H / 2).setDepth(30).setVisible(false);
    this.craftPanel = panel;

    // 패널 배경: 클릭이 월드로 새지 않도록 interactive
    const bg = this.add.rectangle(0, 0, W, H, 0x15111c, 0.96).setStrokeStyle(2, 0x5a4a6a).setInteractive();
    const title = this.add.text(-W / 2 + 18, -H / 2 + 14, '제작', textStyle(20, '#ffe9a8'));
    const close = this.add.text(W / 2 - 18, -H / 2 + 16, 'C / ESC 닫기', textStyle(12, '#8a7f99')).setOrigin(1, 0);
    this.stationInfo = this.add.text(-W / 2 + 80, -H / 2 + 19, '', textStyle(13));
    panel.add([bg, title, close, this.stationInfo]);

    RECIPES.forEach((recipe, i) => {
      const col = Math.floor(i / perCol);
      const r = i % perCol;
      const colCenter = -W / 2 + 7 + col * CRAFT_W + CRAFT_W / 2;
      const y = -H / 2 + 56 + r * (ROW_H + ROW_GAP) + ROW_H / 2;
      const left = colCenter - CRAFT_W / 2 + 14;
      const rowBg = this.add
        .rectangle(colCenter, y, CRAFT_W - 28, ROW_H, 0x231c2e)
        .setStrokeStyle(1, 0x3a3048)
        .setInteractive({ useHandCursor: true });
      const icon = this.add.image(left + 30, y, 'item_' + recipe.result.item).setScale(2.25);
      const count = recipe.result.count > 1 ? ` ×${recipe.result.count}` : '';
      const name = this.add.text(left + 62, y - 21, ITEMS[recipe.result.item].name + count, textStyle(15));
      const stationText = this.add.text(colCenter + CRAFT_W / 2 - 26, y, '', textStyle(13)).setOrigin(1, 0.5);

      const parts: Phaser.GameObjects.GameObject[] = [rowBg, icon, name, stationText];
      const ingTexts: Phaser.GameObjects.Text[] = [];
      // 재료: [아이콘] 이름 보유/필요 — 이름까지 보여줘야 비슷한 광석 아이콘을 헷갈리지 않는다
      let x = left + 62;
      for (const ing of recipe.ingredients) {
        const ingIcon = this.add.image(x + 8, y + 11, 'item_' + ing.item).setScale(1.25);
        const t = this.add.text(x + 20, y + 3, `${ITEMS[ing.item].name} 99/99`, textStyle(13));
        parts.push(ingIcon, t);
        ingTexts.push(t);
        x += 20 + t.width + 16;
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
        row.ingTexts[i]
          .setText(`${ITEMS[ing.item].name} ${have}/${ing.count}`)
          .setColor(have >= ing.count ? COLOR_OK : COLOR_BAD);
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
