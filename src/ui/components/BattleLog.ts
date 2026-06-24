import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';

const LOG_WIDTH = 300;
const LOG_HEIGHT = 330;
const MAX_LINES = 18;
const ENTRY_STYLE = new TextStyle({ fontSize: 11, fill: COLORS.textPrimary, fontFamily: 'Arial, sans-serif', wordWrap: true, wordWrapWidth: LOG_WIDTH - 16 });
const TITLE_STYLE = new TextStyle({ fontSize: 12, fill: COLORS.textDim, fontFamily: 'Arial, sans-serif' });

/** Scrollable battle log panel. Hooked into ctx.log to capture messages. */
export class BattleLog extends Container {
  private logs: string[] = [];

  constructor() {
    super();
    this.x = 20;
    this.y = 45;
  }

  /** Called by BattleScene to push a new log entry. */
  push(msg: string): void {
    this.logs.push(msg);
  }

  refresh(): void {
    this.removeChildren();

    // Panel background
    const bg = new Graphics();
    bg.roundRect(0, 0, LOG_WIDTH, LOG_HEIGHT, 6).fill({ color: COLORS.panelBg, alpha: 0.5 });
    bg.roundRect(0, 0, LOG_WIDTH, LOG_HEIGHT, 6).stroke({ color: COLORS.panelBorder, width: 1 });
    this.addChild(bg);

    // Title
    const title = new Text({ text: '战斗日志', style: TITLE_STYLE });
    title.x = 10;
    title.y = 6;
    this.addChild(title);

    // Entries (newest at bottom)
    const shown = this.logs.slice(-MAX_LINES);
    let y = 24;
    for (const line of shown) {
      const t = new Text({ text: line, style: ENTRY_STYLE });
      t.x = 10;
      t.y = y;
      this.addChild(t);
      y += t.height + 2;
      if (y > LOG_HEIGHT - 4) break;
    }
  }
}
