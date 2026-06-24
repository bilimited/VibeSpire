import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';
import type { Character } from '../../character/base';

const HIGHLIGHT_COLOR = 0xffaa00;
const HINT_STYLE = new TextStyle({ fontSize: 14, fill: COLORS.textGold, fontFamily: 'Arial, sans-serif' });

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

  /** Show targeting UI for the given enemies. Returns a promise-like pattern via callbacks. */
  show(targets: Character[]): void {
    this.removeChildren();
    this.highlights = [];
    this.hint = null;

    // Semi-transparent darken outside? Not needed for now — just highlights.

    this.hint = new Text({ text: '选择目标 (Esc 取消)', style: HINT_STYLE });
    this.hint.x = 20;
    this.hint.y = 10;
    this.addChild(this.hint);

    for (const target of targets) {
      const h = new Graphics();
      h.eventMode = 'static';
      h.cursor = 'pointer';

      // We need target position. EnemyStats panels are in enemyArea.
      // Each enemy panel is 260w × ~140h, positioned at enemyArea.x + i*290
      // We'll use a simpler approach: draw a highlight rect that covers the enemy area
      // and is positioned relative to the overlay's parent (which is the scene root)

      h.on('pointerover', () => {
        h.clear();
        h.roundRect(-4, -4, 268, 148, 8).stroke({ color: 0xffcc00, width: 3 });
      });
      h.on('pointerout', () => {
        h.clear();
        h.roundRect(-4, -4, 268, 148, 8).stroke({ color: HIGHLIGHT_COLOR, width: 2 });
      });
      h.on('pointerdown', (e) => {
        e.stopPropagation();
        if (this.onTargetSelected) this.onTargetSelected(target);
      });

      // Initial draw
      h.roundRect(-4, -4, 268, 148, 8).stroke({ color: HIGHLIGHT_COLOR, width: 2 });

      this.addChild(h);
      this.highlights.push(h);
    }

    this.visible = true;
  }

  /** Position highlights to match enemy panels in scene coordinates. */
  layoutEnemyHighlights(enemyStartX: number, count: number): void {
    for (let i = 0; i < this.highlights.length; i++) {
      const h = this.highlights[i]!;
      h.x = enemyStartX + i * 290;
      h.y = 0;
    }
  }

  hide(): void {
    this.visible = false;
    this.removeChildren();
    this.highlights = [];
  }
}
