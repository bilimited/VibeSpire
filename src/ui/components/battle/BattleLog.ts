import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from '../colors';
import { REGIONS, BATTLE_LOG, TYPO } from '../../layout';
import type { GameContext } from '../../../core/context';
import type { LogEntry } from '../../../core/log_types';
import { LogImportance } from '../../../core/log_types';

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
    this.x = REGIONS.battleLog.x;
    this.y = REGIONS.battleLog.y;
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

    const TITLE_STYLE = new TextStyle({ ...TYPO.statSmall, fill: COLORS.textDim });
    const { w: PANEL_W, h: PANEL_H } = BATTLE_LOG;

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
          ...TYPO.battleLogFilter,
          fill: active ? COLORS.textGold : COLORS.textDim,
          fontWeight: active ? 'bold' : 'normal',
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
      filtered = this.ctx.log.getFiltered({ limit: BATTLE_LOG.maxLines });
    } else {
      filtered = this.ctx.log.getFiltered({
        minImportance: this.importanceFilter,
        limit: BATTLE_LOG.maxLines,
      });
    }

    let y = 40;
    for (const entry of filtered) {
      // Turn-based opacity
      const turnDiff = Math.max(0, currentTurn - entry.turnNumber);
      const alpha = Math.max(BATTLE_LOG.minAlpha, 1 - turnDiff / BATTLE_LOG.maxTurnsBack);

      // Render each segment as an inline Text
      let sx = 10;
      for (const seg of entry.segments) {
        const color = seg.color ?? '#ffffff';
        const t = new Text({
          text: seg.text,
          style: new TextStyle({
            ...TYPO.battleLogEntry,
            fill: color,
          }),
        });
        t.x = sx;
        t.y = y;
        t.alpha = alpha;
        this.addChild(t);
        sx += t.width;
      }

      y += BATTLE_LOG.lineHeight;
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
