import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from '../colors';
import { END_TURN_BTN, TYPO, rightEdgeX, bottomEdgeY } from '../../layout';

/** End Turn button. Calls onEndTurn when clicked during player turn. */
export class EndTurnButton extends Container {
  private bg: Graphics;
  private labelText: Text;
  private _enabled = true;

  onClick: (() => void) | null = null;

  constructor() {
    super();
    this.x = rightEdgeX(END_TURN_BTN.w);
    this.y = bottomEdgeY(END_TURN_BTN.h);

    this.bg = new Graphics();
    this.addChild(this.bg);

    const labelStyle = new TextStyle({ ...TYPO.endTurnBtn, fill: COLORS.button.text });
    this.labelText = new Text({ text: '结束回合 [E]', style: labelStyle });
    this.labelText.anchor.set(0.5);
    this.labelText.x = END_TURN_BTN.w / 2;
    this.labelText.y = END_TURN_BTN.h / 2;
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
    this.bg.roundRect(0, 0, END_TURN_BTN.w, END_TURN_BTN.h, 8).fill(color);
    this.bg.roundRect(0, 0, END_TURN_BTN.w, END_TURN_BTN.h, 8).stroke({ color: COLORS.panelBorder, width: 1 });
  }
}
