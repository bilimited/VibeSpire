import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';
import type { GameContext } from '../../core/context';
import type { LogEntry } from '../../core/log_types';
import { LogImportance } from '../../core/log_types';

const PANEL_W = 300;
const PANEL_H = 330;
const MAX_VISIBLE = 18;
const FONT_SIZE = 11;
const LINE_HEIGHT = 14;
const MAX_TURNS_BACK = 5;
const MIN_ALPHA = 0.15;

const TITLE_STYLE = new TextStyle({
  fontSize: 12,
  fill: COLORS.textDim,
  fontFamily: 'Arial, sans-serif',
});

const FILTER_STYLE = new TextStyle({
  fontSize: 10,
  fontFamily: 'Arial, sans-serif',
});

interface FilterButton {
  label: string;
  value: LogImportance | 'all';
  x: number;
}

/** Scrollable battle log panel with filtering, colored segments, and turn-based opacity. */
export class BattleLog extends Container {
  private ctx: GameContext | null = null;
  private importanceFilter: LogImportance | 'all' = LogImportance.MEDIUM;

  private filterButtons: FilterButton[] = [
    { label: '全部', value: 'all', x: 10 },
    { label: '重要', value: LogImportance.HIGH, x: 48 },
    { label: '普通', value: LogImportance.MEDIUM, x: 100 },
    { label: '次要', value: LogImportance.LOW, x: 148 },
  ];

  constructor() {
    super();
    this.x = 20;
    this.y = 45;
    this.eventMode = 'static';
    this.on('pointerdown', (e) => this.handleClick(e));
  }

  setContext(ctx: GameContext): void {
    this.ctx = ctx;
  }

  // ── Rendering ─────────────────────────────────────────

  refresh(): void {
    if (!this.ctx) return;
    this.removeChildren();

    // Background panel
    const bg = new Graphics();
    bg.roundRect(0, 0, PANEL_W, PANEL_H, 6)
      .fill({ color: COLORS.panelBg, alpha: 0.5 })
      .stroke({ color: COLORS.panelBorder, width: 1 });
    this.addChild(bg);

    // Title
    const title = new Text({ text: '战斗日志', style: TITLE_STYLE });
    title.x = 10;
    title.y = 6;
    this.addChild(title);

    // ── Filter buttons ──
    let fx = 10;
    for (const btn of this.filterButtons) {
      const active = this.importanceFilter === btn.value;
      const t = new Text({
        text: btn.label,
        style: new TextStyle({
          fontSize: 10,
          fill: active ? COLORS.textGold : COLORS.textDim,
          fontWeight: active ? 'bold' : 'normal',
          fontFamily: 'Arial, sans-serif',
        }),
      });
      t.x = fx;
      t.y = 22;
      this.addChild(t);
      // Update button x for hit-testing
      btn.x = fx;
      fx += t.width + 8;
    }

    // ── Log entries ──
    const currentTurn = this.ctx.battle_state.turnNumber;

    let filtered: LogEntry[];
    if (this.importanceFilter === 'all') {
      filtered = this.ctx.log.getFiltered({ limit: MAX_VISIBLE });
    } else {
      filtered = this.ctx.log.getFiltered({
        minImportance: this.importanceFilter,
        limit: MAX_VISIBLE,
      });
    }

    let y = 40;
    for (const entry of filtered) {
      // Turn-based opacity
      const turnDiff = Math.max(0, currentTurn - entry.turnNumber);
      const alpha = Math.max(MIN_ALPHA, 1 - turnDiff / MAX_TURNS_BACK);

      // Render each segment as an inline Text
      let sx = 10;
      for (const seg of entry.segments) {
        const color = seg.color ?? '#ffffff';
        const t = new Text({
          text: seg.text,
          style: new TextStyle({
            fontSize: FONT_SIZE,
            fill: color,
            fontFamily: 'Arial, sans-serif',
          }),
        });
        t.x = sx;
        t.y = y;
        t.alpha = alpha;
        this.addChild(t);
        sx += t.width;
      }

      y += LINE_HEIGHT;
      if (y > PANEL_H - 4) break;
    }
  }

  // ── Filter click handling ─────────────────────────────

  private handleClick(e: any): void {
    const local = this.toLocal(e.global);
    // Only consider clicks in the filter row area
    if (local.y < 20 || local.y > 36) return;

    for (const btn of this.filterButtons) {
      if (local.x >= btn.x && local.x <= btn.x + 36) {
        this.importanceFilter = btn.value;
        this.refresh();
        break;
      }
    }
  }
}
