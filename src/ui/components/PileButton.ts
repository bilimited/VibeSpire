import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';

const BTN_W = 90;
const BTN_H = 28;
const RADIUS = 6;

const LABEL_STYLE = new TextStyle({
  fontSize: 12,
  fill: COLORS.button.text,
  fontFamily: 'Arial, sans-serif',
  fontWeight: 'bold',
});

/**
 * Small reusable button showing a pile name and card count.
 * Used for draw pile / discard pile / exhaust pile viewer buttons.
 */
export class PileButton extends Container {
  private bg: Graphics;
  private labelText: Text;
  private _label: string;
  private _count: number = 0;

  onClick: (() => void) | null = null;

  constructor(label: string) {
    super();
    this._label = label;

    this.bg = new Graphics();
    this.addChild(this.bg);

    this.labelText = new Text({ text: label + ' 0', style: LABEL_STYLE });
    this.labelText.anchor.set(0.5);
    this.labelText.x = BTN_W / 2;
    this.labelText.y = BTN_H / 2;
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

  /** Update the displayed card count. */
  setCount(count: number): void {
    this._count = count;
    this.labelText.text = `${this._label} ${count}`;
  }

  private draw(color: number): void {
    this.bg.clear();
    this.bg.roundRect(0, 0, BTN_W, BTN_H, RADIUS).fill(color);
    this.bg.roundRect(0, 0, BTN_W, BTN_H, RADIUS).stroke({
      color: COLORS.panelBorder,
      width: 1,
    });
  }
}
