import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';
import { INV_PANEL, DESIGN_W, DESIGN_H, OVERLAY_ALPHAS, TYPO, centerX, centerY } from '../layout';
import type { InventorySlots } from '../../items/inventory_slots';
import type { ItemInstance, EquippableItemInstance } from '../../items/instance';

const DURA_GREEN = 0x44cc44;
const DURA_YELLOW = 0xffcc00;
const DURA_RED = 0xcc3333;

export type PanelMode = 'battle' | 'map';

/** Callbacks for inventory actions.
 *  onEquipItem / onUnequipItem are only required in map mode. */
export interface InventoryPanelCallbacks {
  onUseItem: (itemUid: string) => void;
  onEquipItem?: (itemUid: string) => void;
  onUnequipItem?: (slot: string) => void;
  onClose: () => void;
}

type TabType = 'items' | 'equipment';

/**
 * Full-screen inventory modal showing item slots and equipment.
 *
 * Supports two modes:
 * - 'battle': consumable use only, equipment is read-only
 * - 'map': full equip / unequip + consumable use
 */
export class InventoryPanel extends Container {
  private overlay: Graphics;
  private panel: Graphics;
  private titleText: Text;
  private contentArea: Container;

  // Tab buttons
  private itemsTabBtn: Container;
  private equipTabBtn: Container;

  private _visible = false;
  private mode: PanelMode = 'battle';
  private callbacks: InventoryPanelCallbacks | null = null;
  private inventory: InventorySlots | null = null;
  private activeTab: TabType = 'items';

  constructor() {
    super();
    this.visible = false;

    // Dark overlay
    this.overlay = new Graphics();
    this.overlay.eventMode = 'static';
    this.addChild(this.overlay);

    // Panel background
    this.panel = new Graphics();
    this.addChild(this.panel);

    // Title
    this.titleText = new Text({
      text: '物品栏',
      style: new TextStyle({ ...TYPO.title, fill: COLORS.textPrimary }),
    });
    this.titleText.anchor.set(0.5, 0);
    this.addChild(this.titleText);

    // Tab buttons
    this.itemsTabBtn = this.createTabBtn('物品 (4)');
    this.equipTabBtn = this.createTabBtn('装备');
    this.addChild(this.itemsTabBtn);
    this.addChild(this.equipTabBtn);

    // Content area
    this.contentArea = new Container();
    this.addChild(this.contentArea);

    // Close button
    const closeBtn = this.createSmallBtn('关闭', () => this.hide());
    closeBtn.x = INV_PANEL.w - 70;
    closeBtn.y = 10;
    this.addChild(closeBtn);
  }

  // ═══════════════════════════════════════════════════════
  // Public API
  // ═══════════════════════════════════════════════════════

  get isOpen(): boolean {
    return this._visible;
  }

  show(inventory: InventorySlots, callbacks: InventoryPanelCallbacks, mode: PanelMode = 'battle'): void {
    this.inventory = inventory;
    this.callbacks = callbacks;
    this.mode = mode;
    this._visible = true;
    this.visible = true;
    this.renderPanel();
  }

  hide(): void {
    this._visible = false;
    this.visible = false;
    if (this.callbacks?.onClose) {
      this.callbacks.onClose();
    }
    this.callbacks = null;
  }

  refresh(): void {
    if (this._visible && this.inventory) {
      this.renderPanel();
    }
  }

  // ═══════════════════════════════════════════════════════
  // Rendering
  // ═══════════════════════════════════════════════════════

  private renderPanel(): void {
    if (!this.inventory) return;

    // Overlay
    this.overlay.clear();
    this.overlay.rect(0, 0, DESIGN_W, DESIGN_H).fill({ color: 0x000000, alpha: OVERLAY_ALPHAS.choice });

    // Panel bg
    const px = centerX(INV_PANEL.w);
    const py = centerY(INV_PANEL.h);
    this.panel.clear();
    this.panel.roundRect(px, py, INV_PANEL.w, INV_PANEL.h, 10)
      .fill(COLORS.panelBg);
    this.panel.roundRect(px, py, INV_PANEL.w, INV_PANEL.h, 10)
      .stroke({ color: COLORS.panelBorder, width: 2 });

    // Title — reflect current mode
    const titleLabel = this.mode === 'map' ? '物品栏（地图）' : '物品栏';
    this.titleText.text = titleLabel;
    this.titleText.x = px + INV_PANEL.w / 2;
    this.titleText.y = py + 14;

    // Tab buttons
    this.updateTabButtons(px + 20, py + 44);

    // Content
    this.contentArea.removeChildren();
    this.contentArea.x = px + 16;
    this.contentArea.y = py + 74;

    if (this.activeTab === 'items') {
      this.renderItemsTab();
    } else {
      this.renderEquipmentTab();
    }
  }

  private renderItemsTab(): void {
    const inv = this.inventory!;
    for (let i = 0; i < 4; i++) {
      const item = inv.items[i] ?? null;
      const slotY = i * INV_SLOT_H;
      this.renderItemSlot(i, item, slotY);
    }

    // Empty hint
    if (inv.items.every((s) => s === null)) {
      const hint = new Text({
        text: '(物品栏为空)',
        style: new TextStyle({ ...TYPO.subtitle, fill: COLORS.textDim }),
      });
      hint.x = (INV_PANEL.w - 180) / 2;
      hint.y = 160;
      this.contentArea.addChild(hint);
    }
  }

  private renderEquipmentTab(): void {
    const inv = this.inventory!;
    let y = 0;

    // Weapon
    this.renderEquipSlot('⚔ 武器', inv.weapon, 'weapon', y);
    y += INV_SLOT_H;

    // Equipment
    this.renderEquipSlot('🛡 防具', inv.equipment, 'equipment', y);
    y += INV_SLOT_H;

    // Accessories
    this.renderEquipSlot('💍 饰品1', inv.accessories[0] ?? null, 'accessory_1', y);
    y += INV_SLOT_H;
    this.renderEquipSlot('💍 饰品2', inv.accessories[1] ?? null, 'accessory_2', y);
  }

  private renderItemSlot(index: number, item: ItemInstance | null, y: number): void {
    const container = new Container();
    container.y = y;

    // Slot background
    const bg = new Graphics();
    bg.roundRect(0, 0, INV_PANEL.w - 40, INV_SLOT_H - 4, 4)
      .fill(COLORS.button.bg);
    bg.roundRect(0, 0, INV_PANEL.w - 40, INV_SLOT_H - 4, 4)
      .stroke({ color: COLORS.panelBorder, width: 1 });
    container.addChild(bg);

    if (item) {
      // Item name
      const nameStyle = new TextStyle({ ...TYPO.statText, fill: COLORS.textPrimary });
      const nameText = new Text({ text: item.definition.name, style: nameStyle });
      nameText.x = 10;
      nameText.y = 8;
      container.addChild(nameText);

      // Description
      const descStyle = new TextStyle({ ...TYPO.small, fill: COLORS.textDim });
      const descText = new Text({ text: item.definition.description.substring(0, 40), style: descStyle });
      descText.x = 10;
      descText.y = 28;
      container.addChild(descText);

      // Durability bar (equippable items only)
      if (item.definition.maxDurability > 0) {
        const pct = item.durabilityPercent;
        const barX = INV_PANEL.w - 180;
        const barW = 100;
        const barH = 6;
        const barY = 12;

        const duraBg = new Graphics();
        duraBg.roundRect(barX, barY, barW, barH, 3).fill(COLORS.button.bg);
        container.addChild(duraBg);

        let barColor = DURA_GREEN;
        if (pct <= 0.3) barColor = DURA_RED;
        else if (pct <= 0.6) barColor = DURA_YELLOW;

        const duraBar = new Graphics();
        duraBar.roundRect(barX, barY, Math.round(barW * pct), barH, 3).fill(barColor);
        container.addChild(duraBar);

        const duraText = new Text({
          text: `${item.durability}/${item.definition.maxDurability}`,
          style: new TextStyle({ ...TYPO.tiny, fill: COLORS.textDim }),
        });
        duraText.x = barX + barW + 8;
        duraText.y = barY - 2;
        container.addChild(duraText);
      }

      // Action buttons
      if (item.isConsumable) {
        const useBtn = this.createSmallBtn('使用', () => {
          if (this.callbacks) this.callbacks.onUseItem(item.uid);
        });
        useBtn.x = INV_PANEL.w - 100;
        useBtn.y = 8;
        container.addChild(useBtn);
      } else if (item.isEquippable && this.mode === 'map') {
        const equipItem = item as EquippableItemInstance;
        if (!equipItem.isEquipped) {
          const equipBtn = this.createSmallBtn('装备', () => {
            if (this.callbacks?.onEquipItem) this.callbacks.onEquipItem(item.uid);
          });
          equipBtn.x = INV_PANEL.w - 100;
          equipBtn.y = 8;
          container.addChild(equipBtn);
        }
      }
    } else {
      // Empty slot
      const emptyStyle = new TextStyle({ ...TYPO.statText, fill: COLORS.textDim });
      const emptyText = new Text({ text: `[物品槽 ${index + 1} - 空]`, style: emptyStyle });
      emptyText.x = 10;
      emptyText.y = 12;
      container.addChild(emptyText);
    }

    this.contentArea.addChild(container);
  }

  private renderEquipSlot(
    label: string,
    item: EquippableItemInstance | null,
    slotType: string,
    y: number,
  ): void {
    const container = new Container();
    container.y = y;

    // Slot background
    const bg = new Graphics();
    bg.roundRect(0, 0, INV_PANEL.w - 40, INV_SLOT_H - 4, 4)
      .fill(COLORS.button.bg);
    bg.roundRect(0, 0, INV_PANEL.w - 40, INV_SLOT_H - 4, 4)
      .stroke({ color: COLORS.panelBorder, width: 1 });
    container.addChild(bg);

    // Slot label
    const labelStyle = new TextStyle({ ...TYPO.statText, fill: COLORS.textGold });
    const labelText = new Text({ text: label, style: labelStyle });
    labelText.x = 10;
    labelText.y = 8;
    container.addChild(labelText);

    if (item) {
      // Item name
      const nameStyle = new TextStyle({ ...TYPO.statText, fill: COLORS.textPrimary });
      const nameText = new Text({ text: item.definition.name, style: nameStyle });
      nameText.x = 100;
      nameText.y = 8;
      container.addChild(nameText);

      // Durability
      if (item.definition.maxDurability > 0) {
        const pct = item.durabilityPercent;
        const barX = INV_PANEL.w - 180;
        const barW = 100;
        const barH = 6;
        const barY = 12;

        const duraBg = new Graphics();
        duraBg.roundRect(barX, barY, barW, barH, 3).fill(COLORS.button.bg);
        container.addChild(duraBg);

        let barColor = DURA_GREEN;
        if (pct <= 0.3) barColor = DURA_RED;
        else if (pct <= 0.6) barColor = DURA_YELLOW;

        const duraBar = new Graphics();
        duraBar.roundRect(barX, barY, Math.round(barW * pct), barH, 3).fill(barColor);
        container.addChild(duraBar);

        const duraText = new Text({
          text: `${item.durability}/${item.definition.maxDurability}`,
          style: new TextStyle({ ...TYPO.tiny, fill: COLORS.textDim }),
        });
        duraText.x = barX + barW + 8;
        duraText.y = barY - 2;
        container.addChild(duraText);
      }

      // Unequip button — only in map mode
      if (this.mode === 'map') {
        const unequipBtn = this.createSmallBtn('卸下', () => {
          if (this.callbacks?.onUnequipItem) this.callbacks.onUnequipItem(slotType);
        });
        unequipBtn.x = INV_PANEL.w - 100;
        unequipBtn.y = 8;
        container.addChild(unequipBtn);
      }
    } else {
      const emptyStyle = new TextStyle({ ...TYPO.statText, fill: COLORS.textDim });
      const emptyText = new Text({ text: '(空)', style: emptyStyle });
      emptyText.x = 100;
      emptyText.y = 8;
      container.addChild(emptyText);
    }

    this.contentArea.addChild(container);
  }

  // ═══════════════════════════════════════════════════════
  // Helpers
  // ═══════════════════════════════════════════════════════

  private createSmallBtn(label: string, onClick: () => void): Container {
    const btn = new Container();
    const bg = new Graphics();
    bg.roundRect(0, 0, 50, 22, 4).fill(COLORS.button.bg);
    bg.roundRect(0, 0, 50, 22, 4).stroke({ color: COLORS.panelBorder, width: 1 });
    btn.addChild(bg);

    const text = new Text({
      text: label,
      style: new TextStyle({
        fontSize: 11,
        fontFamily: 'Arial, sans-serif',
        fill: COLORS.button.text,
      }),
    });
    text.anchor.set(0.5);
    text.x = 25;
    text.y = 11;
    btn.addChild(text);

    btn.eventMode = 'static';
    btn.cursor = 'pointer';
    btn.on('pointerdown', (e) => {
      e.stopPropagation();
      onClick();
    });
    btn.on('pointerover', () => {
      bg.clear();
      bg.roundRect(0, 0, 50, 22, 4).fill(COLORS.button.hover);
      bg.roundRect(0, 0, 50, 22, 4).stroke({ color: COLORS.panelBorder, width: 1 });
    });
    btn.on('pointerout', () => {
      bg.clear();
      bg.roundRect(0, 0, 50, 22, 4).fill(COLORS.button.bg);
      bg.roundRect(0, 0, 50, 22, 4).stroke({ color: COLORS.panelBorder, width: 1 });
    });

    return btn;
  }

  private createTabBtn(label: string): Container {
    const btn = new Container();
    const bg = new Graphics();
    const w = 90;
    const h = 26;

    const textStyle = new TextStyle({
      fontSize: 13,
      fontFamily: 'Arial, sans-serif',
      fontWeight: 'bold',
      fill: COLORS.button.text,
    });
    const text = new Text({ text: label, style: textStyle });
    text.anchor.set(0.5);
    text.x = w / 2;
    text.y = h / 2;

    btn.addChild(bg);
    btn.addChild(text);

    btn.eventMode = 'static';
    btn.cursor = 'pointer';
    btn.on('pointerdown', (e) => {
      e.stopPropagation();
      if (label.startsWith('物品')) this.activeTab = 'items';
      else this.activeTab = 'equipment';
      this.renderPanel();
    });

    // Store references for updating
    (btn as any)._bg = bg;
    (btn as any)._text = text;
    (btn as any)._w = w;
    (btn as any)._h = h;

    return btn;
  }

  private updateTabButtons(tabX: number, tabY: number): void {
    const drawTab = (btn: Container, active: boolean) => {
      const bg = (btn as any)._bg as Graphics;
      const w = (btn as any)._w as number;
      const h = (btn as any)._h as number;
      bg.clear();
      bg.roundRect(0, 0, w, h, 4)
        .fill(active ? COLORS.highlightBorder : COLORS.button.bg);
      bg.roundRect(0, 0, w, h, 4)
        .stroke({ color: COLORS.panelBorder, width: 1 });
    };

    this.itemsTabBtn.x = tabX;
    this.itemsTabBtn.y = tabY;
    drawTab(this.itemsTabBtn, this.activeTab === 'items');

    this.equipTabBtn.x = tabX + 96;
    this.equipTabBtn.y = tabY;
    drawTab(this.equipTabBtn, this.activeTab === 'equipment');
  }
}

const INV_SLOT_H = 58;
