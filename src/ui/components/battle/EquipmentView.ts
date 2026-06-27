import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from '../colors';
import type { InventorySlots } from '../../../items/inventory_slots';
import type { EquippableItemInstance } from '../../../items/instance';
import { getEquippedItems } from '../../../items/inventory_slots';

const EQ_ITEM_W = 200;
const EQ_ITEM_H = 22;
const EQ_GAP = 4;

/**
 * Compact equipment display rendered inside PlayerStats.
 * Shows equipped items with name and slot icon.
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

/** Single equipped item row: name + slot icon */
class ItemRow extends Container {
  private bg: Graphics;
  private nameText: Text;

  constructor() {
    super();

    this.bg = new Graphics();
    this.addChild(this.bg);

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

    // Background
    this.bg.clear();
    this.bg.roundRect(0, 0, EQ_ITEM_W, EQ_ITEM_H, 3)
      .fill(COLORS.panelBg);
    this.bg.roundRect(0, 0, EQ_ITEM_W, EQ_ITEM_H, 3)
      .stroke({ color: COLORS.panelBorder, width: 1 });

    // Label
    const slotName = getSlotLabel(def);
    this.nameText.text = `${slotName}${def.name}`;
    this.nameText.style.fill = COLORS.textPrimary;
  }
}

function getSlotLabel(def: { slotType?: string | null }): string {
  switch (def.slotType) {
    case 'weapon': return '⚔';
    case 'equipment': return '🛡 ';
    case 'accessory_1':
    case 'accessory_2': return '💍 ';
    default: return '';
  }
}
