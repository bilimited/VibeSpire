import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from '../colors';
import { END_TURN_BTN, TYPO, rightEdgeX, bottomEdgeY } from '../../layout';

/**
 * A small "继续" button shown in the bottom-right corner (replaces EndTurnButton
 * position) between enemy turns. No dark overlay — the battle log stays visible.
 */
export class ContinueOverlay extends Container {
  private bg: Graphics;
  private labelText: Text;
  private resolveFn: (() => void) | null = null;

  constructor() {
    super();
    this.visible = false;

    // Same position as EndTurnButton: bottom-right corner
    this.x = rightEdgeX(END_TURN_BTN.w);
    this.y = bottomEdgeY(END_TURN_BTN.h);

    this.bg = new Graphics();
    this.addChild(this.bg);

    const labelStyle = new TextStyle({ ...TYPO.endTurnBtn, fill: COLORS.button.text });
    this.labelText = new Text({ text: '继续', style: labelStyle });
    this.labelText.anchor.set(0.5);
    this.labelText.x = END_TURN_BTN.w / 2;
    this.labelText.y = END_TURN_BTN.h / 2;
    this.addChild(this.labelText);

    this.eventMode = 'static';
    this.cursor = 'pointer';

    this.on('pointerover', () => this.draw(COLORS.button.hover));
    this.on('pointerout', () => this.draw(COLORS.button.bg));
    this.on('pointerdown', (e) => {
      e.stopPropagation();
      this.onContinue();
    });

    this.draw(COLORS.button.bg);
  }

  /** Show the button and return a Promise that resolves on click. */
  showPrompt(label?: string): Promise<void> {
    if (label) {
      this.labelText.text = label;
    } else {
      this.labelText.text = '继续';
    }
    this.draw(COLORS.button.bg);
    this.visible = true;

    return new Promise<void>((resolve) => {
      this.resolveFn = resolve;
    });
  }

  private onContinue(): void {
    if (!this.resolveFn) return;
    this.visible = false;
    const resolve = this.resolveFn;
    this.resolveFn = null;
    resolve();
  }

  private draw(color: number): void {
    this.bg.clear();
    this.bg.roundRect(0, 0, END_TURN_BTN.w, END_TURN_BTN.h, 8).fill(color);
    this.bg.roundRect(0, 0, END_TURN_BTN.w, END_TURN_BTN.h, 8).stroke({ color: COLORS.panelBorder, width: 1 });
  }
}
