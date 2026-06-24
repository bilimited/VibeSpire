import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';
import type { Enemy } from '../../character/enemy';

const NAME_STYLE = new TextStyle({ fontSize: 15, fill: 0xff6666, fontFamily: 'Arial, sans-serif', fontWeight: 'bold' });
const STAT_STYLE = new TextStyle({ fontSize: 12, fill: COLORS.textPrimary, fontFamily: 'Arial, sans-serif' });
const DIM_STYLE = new TextStyle({ fontSize: 11, fill: COLORS.textDim, fontFamily: 'Arial, sans-serif' });
const INTENT_STYLE = new TextStyle({ fontSize: 13, fill: COLORS.textGold, fontFamily: 'Arial, sans-serif' });
const DEAD_STYLE = new TextStyle({ fontSize: 13, fill: 0x666666, fontFamily: 'Arial, sans-serif' });

const PANEL_W = 260;
const PANEL_H = 140;

/** Renders a single enemy's HP bar, block, intent, and powers. */
export class EnemyStats extends Container {
  private enemy: Enemy;

  constructor(enemy: Enemy) {
    super();
    this.enemy = enemy;
  }

  refresh(): void {
    this.removeChildren();
    const e = this.enemy;

    // Panel background
    const bg = new Graphics();
    bg.roundRect(0, 0, PANEL_W, PANEL_H, 6).fill({ color: COLORS.panelBg, alpha: 0.6 });
    bg.roundRect(0, 0, PANEL_W, PANEL_H, 6).stroke({ color: COLORS.panelBorder, width: 1 });
    this.addChild(bg);

    let cx = 10;
    let cy = 8;
    const alpha = e.isAlive ? 1 : 0.4;

    // Name
    const name = new Text({ text: e.name, style: e.isAlive ? NAME_STYLE : DEAD_STYLE });
    name.x = cx;
    name.y = cy;
    name.alpha = alpha;
    this.addChild(name);

    if (!e.isAlive) {
      const deadLabel = new Text({ text: '[阵亡]', style: new TextStyle({ fontSize: 12, fill: 0xcc3333, fontFamily: 'Arial, sans-serif' }) });
      deadLabel.x = cx + 80;
      deadLabel.y = cy + 1;
      this.addChild(deadLabel);
    }

    cy += 22;

    // HP bar
    const barW = PANEL_W - 20;
    const barH = 14;
    const hpBg = new Graphics();
    hpBg.roundRect(cx, cy, barW, barH, 3).fill(COLORS.hpBarBg);
    hpBg.alpha = alpha;
    this.addChild(hpBg);

    const hpRatio = Math.max(0, e.hp / e.maxHp);
    if (hpRatio > 0) {
      const hpFill = new Graphics();
      hpFill.roundRect(cx, cy, barW * hpRatio, barH, 3).fill(COLORS.hpBarFill);
      hpFill.alpha = alpha;
      this.addChild(hpFill);
    }

    const hpText = new Text({
      text: `HP ${Math.max(0, e.hp)}/${e.maxHp}`,
      style: new TextStyle({ fontSize: 11, fill: COLORS.hpText, fontFamily: 'Arial, sans-serif' }),
    });
    hpText.x = cx;
    hpText.y = cy + 1;
    hpText.alpha = alpha;
    this.addChild(hpText);

    cy += barH + 6;

    // Block
    if (e.block > 0) {
      const blockText = new Text({
        text: `格挡 ${e.block}`,
        style: new TextStyle({ fontSize: 12, fill: COLORS.blockText, fontFamily: 'Arial, sans-serif' }),
      });
      blockText.x = cx;
      blockText.y = cy;
      blockText.alpha = alpha;
      this.addChild(blockText);
      cy += 18;
    } else {
      cy += 2;
    }

    // Intent
    const intent = e.nextIntent;
    if (intent) {
      const intentText = new Text({
        text: `意图: ${intent.description}`,
        style: INTENT_STYLE,
      });
      intentText.x = cx;
      intentText.y = cy;
      intentText.alpha = alpha;
      this.addChild(intentText);
      cy += 20;
    }

    // Powers
    if (e.powers.length > 0) {
      const parts = e.powers.map((p) => {
        let s = `${p.name} x${p.amount}`;
        if (p.turnsRemaining > 0) s += ` (${p.turnsRemaining}回合)`;
        return s;
      });
      const powerText = new Text({
        text: parts.join('  '),
        style: new TextStyle({ fontSize: 11, fill: COLORS.powerText, fontFamily: 'Arial, sans-serif' }),
      });
      powerText.x = cx;
      powerText.y = cy;
      powerText.alpha = alpha;
      this.addChild(powerText);
    }
  }
}
