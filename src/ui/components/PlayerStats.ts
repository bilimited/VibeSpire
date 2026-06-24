import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';
import type { Player } from '../../character/player';

const NAME_STYLE = new TextStyle({ fontSize: 16, fill: COLORS.textPrimary, fontFamily: 'Arial, sans-serif', fontWeight: 'bold' });
const STAT_STYLE = new TextStyle({ fontSize: 13, fill: COLORS.textPrimary, fontFamily: 'Arial, sans-serif' });
const DIM_STYLE = new TextStyle({ fontSize: 12, fill: COLORS.textDim, fontFamily: 'Arial, sans-serif' });
const POWER_STYLE = new TextStyle({ fontSize: 11, fill: COLORS.powerText, fontFamily: 'Arial, sans-serif' });

/** Renders player HP bar, block, energy orbs, and power list. */
export class PlayerStats extends Container {
  constructor() {
    super();
    this.x = 20;
    this.y = 450;
  }

  refresh(player: Player): void {
    this.removeChildren();

    // Name
    const name = new Text({ text: player.name, style: NAME_STYLE });
    name.y = 0;
    this.addChild(name);

    // HP bar
    const hpBarW = 220;
    const hpBarH = 16;
    const hpBarY = 22;

    const hpBg = new Graphics();
    hpBg.roundRect(0, hpBarY, hpBarW, hpBarH, 3).fill(COLORS.hpBarBg);
    this.addChild(hpBg);

    const hpRatio = Math.max(0, player.hp / player.maxHp);
    if (hpRatio > 0) {
      const hpFill = new Graphics();
      hpFill.roundRect(0, hpBarY, hpBarW * hpRatio, hpBarH, 3).fill(COLORS.hpBarFill);
      this.addChild(hpFill);
    }

    const hpText = new Text({
      text: `HP ${player.hp}/${player.maxHp}`,
      style: new TextStyle({ fontSize: 12, fill: COLORS.hpText, fontFamily: 'Arial, sans-serif' }),
    });
    hpText.x = hpBarW + 10;
    hpText.y = hpBarY + 1;
    this.addChild(hpText);

    // Block (only show if > 0)
    let nextY = hpBarY + hpBarH + 6;
    if (player.block > 0) {
      const blockBg = new Graphics();
      blockBg.roundRect(0, nextY, hpBarW, 10, 2).fill(0x0a2030);
      this.addChild(blockBg);

      const blockFill = new Graphics();
      blockFill.roundRect(0, nextY, hpBarW * Math.min(1, player.block / 30), 10, 2).fill(COLORS.blockBarFill);
      this.addChild(blockFill);

      const blockText = new Text({
        text: `格挡 ${player.block}`,
        style: new TextStyle({ fontSize: 11, fill: COLORS.blockText, fontFamily: 'Arial, sans-serif' }),
      });
      blockText.x = hpBarW + 10;
      blockText.y = nextY - 2;
      this.addChild(blockText);

      nextY += 16;
    }

    // Energy orbs
    nextY += 4;
    const energyLabel = new Text({ text: '能量', style: DIM_STYLE });
    energyLabel.y = nextY;
    this.addChild(energyLabel);

    const orbR = 7;
    const orbGap = 20;
    const orbY = nextY + 2;
    const orbStartX = 38;
    for (let i = 0; i < player.maxEnergy; i++) {
      const orb = new Graphics();
      orb.circle(orbStartX + i * orbGap, orbY, orbR);
      orb.fill(i < player.energy ? COLORS.energyFull : COLORS.energyEmpty);
      this.addChild(orb);
    }

    const energyText = new Text({
      text: `${player.energy}/${player.maxEnergy}`,
      style: STAT_STYLE,
    });
    energyText.x = orbStartX + player.maxEnergy * orbGap + 8;
    energyText.y = nextY - 2;
    this.addChild(energyText);

    nextY += 24;

    // Powers
    if (player.powers.length > 0) {
      const powerLabel = new Text({ text: '增益: ', style: DIM_STYLE });
      powerLabel.y = nextY;
      this.addChild(powerLabel);

      const parts = player.powers.map((p) => {
        let s = `${p.name} x${p.amount}`;
        if (p.turnsRemaining > 0) s += ` (${p.turnsRemaining}回合)`;
        return s;
      });
      const powerText = new Text({ text: parts.join('  '), style: POWER_STYLE });
      powerText.x = 36;
      powerText.y = nextY;
      this.addChild(powerText);
    }
  }
}
