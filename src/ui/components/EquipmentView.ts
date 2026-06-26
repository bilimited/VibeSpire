import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';
import type { InventorySlots } from '../../items/inventory_slots';
import type { EquippableItemInstance } from '../../items/instance';
import { getEquippedItems } from '../../items/inventory_slots';

const EQ_ITEM_W = 200;
const EQ_ITEM_H = 22;
const EQ_GAP = 4;
const DURA_GREEN = 0x44cc44;
const DURA_YELLOW = 0xffcc00;
const DURA_RED = 0xcc3333;

/**
 * Compact equipment display rendered inside PlayerStats.
 * Shows equipped items with name and durability bar.
 */
export class EquipmentView extends Container {
  private items: ItemRow[] = [];

  constructor() {
    super();
  }

  refresh(inventory: InventorySlots): void {
    const equipped = getEquippedItems(inventory);

    if (equipped.length === 0) {
      this.removeChildren();
      this.items = [];
      return;
    }

    // Reconcile children count
    while (this.items.length > equipped.length) {
      const row = this.items.pop()!;
      this.removeChild(row);
    }
    while (this.items.length < equipped.length) {
      const row = new ItemRow();
      this.addChild(row);
      this.items.push(row);
    }

    // Update each row
    for (let i = 0; i < equipped.length; i++) {
      const item = equipped[i]!;
      this.items[i]!.refresh(item);
      this.items[i]!.y = i * (EQ_ITEM_H + EQ_GAP);
    }
  }
}

/** Single equipped item row: name + durability bar */
class ItemRow extends Container {
  private bg: Graphics;
  private nameText: Text;
  private duraBar: Graphics;
  private duraBg: Graphics;

  constructor() {
    super();

    this.bg = new Graphics();
    this.addChild(this.bg);

    this.duraBg = new Graphics();
    this.addChild(this.duraBg);

    this.duraBar = new Graphics();
    this.addChild(this.duraBar);

    const style = new TextStyle({
      fontSize: 11,
      fontFamily: 'Arial, sans-serif',
      fill: COLORS.textPrimary,
    });
    this.nameText = new Text({ text: '', style });
    this.nameText.x = 6;
    this.nameText.y = 1;
    this.addChild(this.nameText);
  }

  refresh(item: EquippableItemInstance): void {
    const def = item.definition;
    const pct = item.durabilityPercent;

    // Durability bar color: green > 60%, yellow > 30%, red < 30%
    let barColor = DURA_GREEN;
    if (pct <= 0.3) barColor = DURA_RED;
    else if (pct <= 0.6) barColor = DURA_YELLOW;

    // Background
    this.bg.clear();
    this.bg.roundRect(0, 0, EQ_ITEM_W, EQ_ITEM_H, 3)
      .fill(COLORS.panelBg);
    this.bg.roundRect(0, 0, EQ_ITEM_W, EQ_ITEM_H, 3)
      .stroke({ color: COLORS.panelBorder, width: 1 });

    // Label
    const slotName = getSlotLabel(def);
    this.nameText.text = `${slotName}${def.name}`;
    if (item.isBroken) {
      this.nameText.text += ' [损坏]';
      this.nameText.style.fill = DURA_RED;
    } else {
      this.nameText.style.fill = COLORS.textPrimary;
    }

    // Durability bar (only for items with durability)
    if (def.maxDurability > 0) {
      const barY = EQ_ITEM_H - 6;
      const barW = EQ_ITEM_W - 12;
      const barH = 4;
      const barX = 6;

      this.duraBg.clear();
      this.duraBg.roundRect(barX, barY, barW, barH, 2)
        .fill(COLORS.button.bg);

      this.duraBar.clear();
      this.duraBar.roundRect(barX, barY, Math.round(barW * pct), barH, 2)
        .fill(barColor);
    } else {
      this.duraBar.clear();
      this.duraBg.clear();
    }
  }
}

function getSlotLabel(def: { slotType?: string | null }): string {
  switch (def.slotType) {
    case 'weapon': return '⚔ ';
    case 'equipment': return '🛡 ';
    case 'accessory_1':
    case 'accessory_2': return '💍 ';
    default: return '';
  }
}
