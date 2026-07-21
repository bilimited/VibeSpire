import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from '../colors';
import { REGIONS, PLAYER_STATS, TYPO } from '../../layout';
import type { Player } from '../../../character/player';
import { EquipmentView } from './EquipmentView';
import type { CharacterVisualState } from '../../presentation/BattlePresentationTypes';

/** Renders player HP bar, block, energy orbs, and power list. */
export class PlayerStats extends Container {
  constructor() {
    super();
    this.x = REGIONS.playerStats.x;
    this.y = REGIONS.playerStats.y;
  }

  refresh(player: Player, visual?: CharacterVisualState): void {
    this.removeChildren();
    const hp = visual?.hp ?? player.hp;
    const maxHp = visual?.maxHp ?? player.maxHp;
    const block = visual?.block ?? player.block;

    const NAME_STYLE = new TextStyle({ ...TYPO.playerName, fill: COLORS.textPrimary });
    const STAT_STYLE = new TextStyle({ ...TYPO.statText, fill: COLORS.textPrimary });
    const DIM_STYLE = new TextStyle({ ...TYPO.statSmall, fill: COLORS.textDim });
    const POWER_STYLE = new TextStyle({ ...TYPO.powerText, fill: COLORS.powerText });

    // Name
    const name = new Text({ text: player.name, style: NAME_STYLE });
    name.y = 0;
    this.addChild(name);

    // HP bar
    const { w: hpBarW, h: hpBarH, y: hpBarY } = PLAYER_STATS.hpBar;

    const hpBg = new Graphics();
    hpBg.roundRect(0, hpBarY, hpBarW, hpBarH, 3).fill(COLORS.hpBarBg);
    this.addChild(hpBg);

    const hpRatio = Math.max(0, hp / maxHp);
    if (hpRatio > 0) {
      const hpFill = new Graphics();
      hpFill.roundRect(0, hpBarY, hpBarW * hpRatio, hpBarH, 3).fill(COLORS.hpBarFill);
      this.addChild(hpFill);
    }

    const hpText = new Text({
      text: `HP ${Math.max(0, hp)}/${maxHp}`,
      style: new TextStyle({ ...TYPO.statSmall, fill: COLORS.hpText }),
    });
    hpText.x = hpBarW + 10;
    hpText.y = hpBarY + 1;
    this.addChild(hpText);

    // Block (only show if > 0)
    let nextY = hpBarY + hpBarH + 6;
    if (block > 0) {
      const { h: blockH, maxVisual } = PLAYER_STATS.blockBar;

      const blockBg = new Graphics();
      blockBg.roundRect(0, nextY, hpBarW, blockH, 2).fill(0x0a2030);
      this.addChild(blockBg);

      const blockFill = new Graphics();
      blockFill.roundRect(0, nextY, hpBarW * Math.min(1, block / maxVisual), blockH, 2).fill(COLORS.blockBarFill);
      this.addChild(blockFill);

      const blockText = new Text({
        text: `格挡 ${block}`,
        style: new TextStyle({ ...TYPO.powerText, fill: COLORS.blockText }),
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

    const { r: orbR, gap: orbGap, startX: orbStartX } = PLAYER_STATS.energyOrb;
    const orbY = nextY + 2;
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

      nextY += 18;
    }

    // Equipment
    const equipView = new EquipmentView();
    equipView.refresh(player.inventory);
    equipView.y = nextY;
    this.addChild(equipView);
  }
}
