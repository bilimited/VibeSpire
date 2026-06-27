import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from '../colors';
import { PILE_BTN, TYPO } from '../../layout';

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

    const labelStyle = new TextStyle({ ...TYPO.pileBtn, fill: COLORS.button.text });
    this.labelText = new Text({ text: label + ' 0', style: labelStyle });
    this.labelText.anchor.set(0.5);
    this.labelText.x = PILE_BTN.w / 2;
    this.labelText.y = PILE_BTN.h / 2;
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
    this.bg.roundRect(0, 0, PILE_BTN.w, PILE_BTN.h, PILE_BTN.radius).fill(color);
    this.bg.roundRect(0, 0, PILE_BTN.w, PILE_BTN.h, PILE_BTN.radius).stroke({
      color: COLORS.panelBorder,
      width: 1,
    });
  }
}
