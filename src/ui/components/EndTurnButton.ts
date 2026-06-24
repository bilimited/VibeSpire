import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';

const BTN_W = 130;
const BTN_H = 48;
const LABEL_STYLE = new TextStyle({ fontSize: 15, fill: COLORS.button.text, fontFamily: 'Arial, sans-serif', fontWeight: 'bold' });

/** End Turn button. Calls onEndTurn when clicked during player turn. */
export class EndTurnButton extends Container {
  private bg: Graphics;
  private labelText: Text;
  private _enabled = true;

  onClick: (() => void) | null = null;

  constructor() {
    super();
    this.x = 1280 - BTN_W - 30;
    this.y = 720 - BTN_H - 12;

    this.bg = new Graphics();
    this.addChild(this.bg);

    this.labelText = new Text({ text: '结束回合 [E]', style: LABEL_STYLE });
    this.labelText.anchor.set(0.5);
    this.labelText.x = BTN_W / 2;
    this.labelText.y = BTN_H / 2;
    this.addChild(this.labelText);

    this.eventMode = 'static';
    this.cursor = 'pointer';

    this.on('pointerover', () => { if (this._enabled) this.draw(COLORS.button.hover); });
    this.on('pointerout', () => { if (this._enabled) this.draw(COLORS.button.bg); });
    this.on('pointerdown', (e) => {
      e.stopPropagation();
      if (this._enabled && this.onClick) this.onClick();
    });

    this.draw(COLORS.button.bg);
  }

  set enabled(v: boolean) {
    this._enabled = v;
    this.cursor = v ? 'pointer' : 'default';
    this.draw(v ? COLORS.button.bg : COLORS.button.disabled);
    this.labelText.alpha = v ? 1 : 0.4;
  }

  private draw(color: number): void {
    this.bg.clear();
    this.bg.roundRect(0, 0, BTN_W, BTN_H, 8).fill(color);
    this.bg.roundRect(0, 0, BTN_W, BTN_H, 8).stroke({ color: COLORS.panelBorder, width: 1 });
  }
}
