import Phaser from 'phaser';
import { ITEMS, type ItemDef } from '../data/items';

export interface ItemStack {
  id: string;
  count: number;
}

/**
 * 지금은 핫바 10칸 = 인벤토리 전체.
 * 변경 시 'changed' 이벤트를 보낸다.
 */
export class Inventory extends Phaser.Events.EventEmitter {
  readonly slots: (ItemStack | null)[];
  selected = 0;

  constructor(size = 10) {
    super();
    this.slots = Array.from({ length: size }, () => null);
  }

  /** 아이템을 넣고, 공간이 없어 못 넣은 개수를 반환 */
  add(id: string, count: number): number {
    const def = ITEMS[id];
    if (!def) throw new Error(`Unknown item: ${id}`);
    let left = count;

    for (const s of this.slots) {
      if (left <= 0) break;
      if (s && s.id === id && s.count < def.maxStack) {
        const n = Math.min(left, def.maxStack - s.count);
        s.count += n;
        left -= n;
      }
    }
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      if (!this.slots[i]) {
        const n = Math.min(left, def.maxStack);
        this.slots[i] = { id, count: n };
        left -= n;
      }
    }
    if (left !== count) this.emit('changed');
    return left;
  }

  /** 전체 슬롯에 있는 해당 아이템 총 개수 */
  count(id: string): number {
    return this.slots.reduce((n, s) => n + (s?.id === id ? s.count : 0), 0);
  }

  /** count개가 모두 들어갈 자리가 있는지 */
  canAdd(id: string, count: number): boolean {
    const max = ITEMS[id].maxStack;
    let room = 0;
    for (const s of this.slots) room += !s ? max : s.id === id ? max - s.count : 0;
    return room >= count;
  }

  /** 여러 슬롯에 걸쳐 n개 제거 (뒤쪽 슬롯부터). 부족하면 아무것도 안 하고 false */
  remove(id: string, n: number): boolean {
    if (this.count(id) < n) return false;
    let left = n;
    for (let i = this.slots.length - 1; i >= 0 && left > 0; i--) {
      const s = this.slots[i];
      if (s?.id !== id) continue;
      const take = Math.min(left, s.count);
      s.count -= take;
      left -= take;
      if (s.count === 0) this.slots[i] = null;
    }
    this.emit('changed');
    return true;
  }

  /** 선택된 슬롯에서 n개 소모. 부족하면 아무것도 안 하고 false */
  consumeSelected(n = 1): boolean {
    const s = this.slots[this.selected];
    if (!s || s.count < n) return false;
    s.count -= n;
    if (s.count === 0) this.slots[this.selected] = null;
    this.emit('changed');
    return true;
  }

  select(index: number) {
    const n = this.slots.length;
    this.selected = ((index % n) + n) % n;
    this.emit('changed');
  }

  get selectedItem(): ItemDef | null {
    const s = this.slots[this.selected];
    return s ? ITEMS[s.id] : null;
  }
}
