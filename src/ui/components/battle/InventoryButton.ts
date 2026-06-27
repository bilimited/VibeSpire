import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from '../colors';
import { INV_BTN } from '../../layout';

/**
 * Inventory toggle button for the battle HUD.
 * Shows item count badge and opens the inventory panel on click.
 */
export class InventoryButton extends Container {
  private bg: Graphics;
  private labelText: Text;
  private _itemCount: number = 0;

  onClick: (() => void) | null = null;

  constructor() {
    super();

    this.bg = new Graphics();
    this.addChild(this.bg);

    const labelStyle = new TextStyle({
      fontSize: 14,
      fontFamily: 'Arial, sans-serif',
      fontWeight: 'bold',
      fill: COLORS.button.text,
    });
    this.labelText = new Text({ text: '🎒 物品 0', style: labelStyle });
    this.labelText.anchor.set(0.5);
    this.labelText.x = INV_BTN.w / 2;
    this.labelText.y = INV_BTN.h / 2;
    this.addChild(this.labelText);

    this.eventMode = 'static';
    this.cursor = 'pointer';

    this.on('pointerover', () => this.draw(COLORS.button.hover));
    this.on('pointerout', () => this.draw(COLORS.button.bg));
    this.on('pointerdown', (e) => {
      e.stopPropagation();
      if (this.onClick) this.onClick();
    });

    this.draw(COLORS.button.bg);
  }

  /** Update the displayed item count (non-null items in inventory). */
  setItemCount(count: number): void {
    this._itemCount = count;
    this.labelText.text = `🎒 物品 ${count}`;
  }

  private draw(color: number): void {
    this.bg.clear();
    this.bg.roundRect(0, 0, INV_BTN.w, INV_BTN.h, INV_BTN.radius).fill(color);
    this.bg.roundRect(0, 0, INV_BTN.w, INV_BTN.h, INV_BTN.radius).stroke({
      color: COLORS.panelBorder,
      width: 1,
    });
  }
}
