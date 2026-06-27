import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from '../colors';
import { ENEMY_PANEL, TYPO } from '../../layout';
import type { Character } from '../../../character/base';

const HIGHLIGHT_COLOR = 0xffaa00;
const HIGHLIGHT_PAD = 4;

/** Highlights clickable enemies when the player needs to pick a target. */
export class TargetOverlay extends Container {
  private highlights: Graphics[] = [];
  private hint: Text | null = null;

  onTargetSelected: ((target: Character) => void) | null = null;
  onCancel: (() => void) | null = null;

  constructor() {
    super();
    this.visible = false;

    // Listen for Escape to cancel
    this.eventMode = 'static';
    this.on('pointerdown', (e) => {
      // Only cancel if clicking on the overlay background (not on enemies)
      if (e.target === this && this.onCancel) this.onCancel();
    });
  }

  /** Show targeting UI for the given enemies. */
  show(targets: Character[]): void {
    this.removeChildren();
    this.highlights = [];
    this.hint = null;

    this.hint = new Text({
      text: '选择目标 (Esc 取消)',
      style: new TextStyle({ ...TYPO.targetHint, fill: COLORS.textGold }),
    });
    this.hint.x = 20;
    this.hint.y = 10;
    this.addChild(this.hint);

    const { w: panelW, h: panelH } = ENEMY_PANEL;
    const highlightW = panelW + HIGHLIGHT_PAD * 2;
    const highlightH = panelH + HIGHLIGHT_PAD * 2;

    for (const target of targets) {
      const h = new Graphics();
      h.eventMode = 'static';
      h.cursor = 'pointer';

      // Helper: draw the highlight with a nearly-transparent fill so the
      // entire rectangle interior is clickable (stroke-only Graphics have
      // hit areas limited to the thin stroke line itself).
      const drawHighlight = (g: Graphics, color: number, width: number) => {
        g.clear();
        g.roundRect(-HIGHLIGHT_PAD, -HIGHLIGHT_PAD, highlightW, highlightH, 8)
          .fill({ color: HIGHLIGHT_COLOR, alpha: 0.01 })
          .stroke({ color, width });
      };

      h.on('pointerover', () => drawHighlight(h, 0xffcc00, 3));
      h.on('pointerout', () => drawHighlight(h, HIGHLIGHT_COLOR, 2));
      h.on('pointerdown', (e) => {
        e.stopPropagation();
        if (this.onTargetSelected) this.onTargetSelected(target);
      });

      // Initial draw
      drawHighlight(h, HIGHLIGHT_COLOR, 2);

      this.addChild(h);
      this.highlights.push(h);
    }

    this.visible = true;
  }

  /** Position highlights to match enemy panels in scene coordinates. */
  layoutEnemyHighlights(enemyStartX: number, enemyStartY: number, _count: number): void {
    for (let i = 0; i < this.highlights.length; i++) {
      const h = this.highlights[i]!;
      h.x = enemyStartX + i * ENEMY_PANEL.gap;
      h.y = enemyStartY;
    }
  }

  hide(): void {
    this.visible = false;
    this.removeChildren();
    this.highlights = [];
  }
}
