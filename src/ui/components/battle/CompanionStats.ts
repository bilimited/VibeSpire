import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from '../colors';
import { COMPANION_PANEL, TYPO } from '../../layout';
import type { Companion } from '../../../character/companion';
import type { CharacterVisualState } from '../../presentation/BattlePresentationTypes';

/** Renders a single companion's HP bar, block, intent, and powers. */
export class CompanionStats extends Container {
  private companion: Companion;

  constructor(companion: Companion) {
    super();
    this.companion = companion;
  }

  refresh(visual?: CharacterVisualState): void {
    this.removeChildren();
    const c = this.companion;
    const hp = visual?.hp ?? c.hp;
    const maxHp = visual?.maxHp ?? c.maxHp;
    const block = visual?.block ?? c.block;
    const alive = visual?.alive ?? c.isAlive;

    const NAME_STYLE = new TextStyle({ ...TYPO.enemyName, fill: 0x66ff66 });
    const STAT_STYLE = new TextStyle({ ...TYPO.statSmall, fill: COLORS.textPrimary });
    const DIM_STYLE = new TextStyle({ ...TYPO.powerText, fill: COLORS.textDim });
    const INTENT_STYLE = new TextStyle({ ...TYPO.intentText, fill: COLORS.textGold });
    const DEAD_STYLE = new TextStyle({ ...TYPO.intentText, fill: 0x666666 });

    const { w: PANEL_W, h: PANEL_H, padX, padY } = COMPANION_PANEL;

    // Panel background
    const bg = new Graphics();
    bg.roundRect(0, 0, PANEL_W, PANEL_H, 6).fill({ color: COLORS.panelBg, alpha: 0.6 });
    bg.roundRect(0, 0, PANEL_W, PANEL_H, 6).stroke({ color: COLORS.panelBorder, width: 1 });
    this.addChild(bg);

    let cx = padX;
    let cy = padY;
    const alpha = alive ? 1 : 0.4;

    // Name
    const name = new Text({ text: c.name, style: alive ? NAME_STYLE : DEAD_STYLE });
    name.x = cx;
    name.y = cy;
    name.alpha = alpha;
    this.addChild(name);

    if (!alive) {
      const deadLabel = new Text({
        text: '[阵亡]',
        style: new TextStyle({ ...TYPO.deadLabel, fill: 0xcc3333 }),
      });
      deadLabel.x = cx + 80;
      deadLabel.y = cy + 1;
      this.addChild(deadLabel);
    }

    cy += 22;

    // HP bar
    const barW = PANEL_W - padX * 2;
    const barH = 14;
    const hpBg = new Graphics();
    hpBg.roundRect(cx, cy, barW, barH, 3).fill(COLORS.hpBarBg);
    hpBg.alpha = alpha;
    this.addChild(hpBg);

    const hpRatio = Math.max(0, hp / maxHp);
    if (hpRatio > 0) {
      const hpFill = new Graphics();
      hpFill.roundRect(cx, cy, barW * hpRatio, barH, 3).fill(COLORS.hpBarFill);
      hpFill.alpha = alpha;
      this.addChild(hpFill);
    }

    const hpText = new Text({
      text: `HP ${Math.max(0, hp)}/${maxHp}`,
      style: new TextStyle({ ...TYPO.powerText, fill: COLORS.hpText }),
    });
    hpText.x = cx;
    hpText.y = cy + 1;
    hpText.alpha = alpha;
    this.addChild(hpText);

    cy += barH + 6;

    // Block
    if (block > 0) {
      const blockText = new Text({
        text: `格挡 ${block}`,
        style: new TextStyle({ ...TYPO.statSmall, fill: COLORS.blockText }),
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
    const intent = c.nextIntent;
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
    if (c.powers.length > 0) {
      const parts = c.powers.map((p) => {
        let s = `${p.name} x${p.amount}`;
        if (p.turnsRemaining > 0) s += ` (${p.turnsRemaining}回合)`;
        return s;
      });
      const powerText = new Text({
        text: parts.join('  '),
        style: new TextStyle({ ...TYPO.powerText, fill: COLORS.powerText }),
      });
      powerText.x = cx;
      powerText.y = cy;
      powerText.alpha = alpha;
      this.addChild(powerText);
    }
  }
}
