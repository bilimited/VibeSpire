import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';
import { CardType, TargetType } from '../../card/enums';
import type { CardDefinition } from '../../card/definition';

export const CARD_W = 120;
export const CARD_H = 170;

const COST_STYLE = new TextStyle({ fontSize: 16, fill: 0xffffff, fontFamily: 'Arial, sans-serif', fontWeight: 'bold' });
const NAME_STYLE = new TextStyle({ fontSize: 13, fill: 0xffffff, fontFamily: 'Arial, sans-serif', fontWeight: 'bold', wordWrap: true, wordWrapWidth: CARD_W - 16, align: 'center' });
const DESC_STYLE = new TextStyle({ fontSize: 10, fill: 0xcccccc, fontFamily: 'Arial, sans-serif', wordWrap: true, wordWrapWidth: CARD_W - 16, align: 'center' });
const TYPE_STYLE = new TextStyle({ fontSize: 9, fill: 0x888899, fontFamily: 'Arial, sans-serif' });

const TYPE_LABELS: Record<string, string> = {
  [CardType.ATTACK]: 'ATTACK',
  [CardType.SKILL]: 'SKILL',
  [CardType.POWER]: 'POWER',
  [CardType.STATUS]: 'STATUS',
  [CardType.CURSE]: 'CURSE',
};

function cardColors(ct: CardType) {
  switch (ct) {
    case CardType.ATTACK: return COLORS.card.attack;
    case CardType.SKILL:  return COLORS.card.skill;
    case CardType.POWER:  return COLORS.card.power;
    case CardType.STATUS: return COLORS.card.status;
    case CardType.CURSE:  return COLORS.card.curse;
    default:              return COLORS.card.status;
  }
}

function targetIcon(tt: TargetType): string {
  switch (tt) {
    case TargetType.SELF: return '';
    case TargetType.SINGLE_ENEMY: return '→';
    case TargetType.ALL_ENEMIES: return '⇉';
    case TargetType.RANDOM_ENEMY: return '?';
    case TargetType.NONE: return '';
  }
}

/** Creates a static card graphic from a CardDefinition. */
export function createCardGraphic(
  def: CardDefinition,
  cost: number,
  playable: boolean,
): Container {
  const c = new Container();
  const colors = cardColors(def.cardType);

  // Card background (rounded rect)
  const bg = new Graphics();
  const fillColor = playable ? colors.fill : 0x1a1a1a;
  const borderColor = playable ? colors.border : 0x444444;
  bg.roundRect(0, 0, CARD_W, CARD_H, 8).fill(fillColor);
  bg.roundRect(0, 0, CARD_W, CARD_H, 8).stroke({ color: borderColor, width: 1.5 });
  c.addChild(bg);

  if (!playable) {
    c.alpha = 0.5;
  }

  // Cost badge (circle, top-left)
  const costX = 16;
  const costY = 16;
  const costR = 13;
  const costBg = new Graphics();
  costBg.circle(costX, costY, costR).fill(playable ? 0x1a1a2e : 0x333333);
  costBg.circle(costX, costY, costR).stroke({ color: playable ? borderColor : 0x555555, width: 1 });
  c.addChild(costBg);

  const costText = new Text({ text: String(cost), style: COST_STYLE });
  costText.anchor.set(0.5);
  costText.x = costX;
  costText.y = costY;
  c.addChild(costText);

  // Card name (below cost badge, centered)
  const name = new Text({ text: def.name, style: NAME_STYLE });
  name.anchor.set(0.5, 0);
  name.x = CARD_W / 2;
  name.y = 38;
  c.addChild(name);

  // Description (centered in middle area)
  if (def.description) {
    const desc = new Text({ text: def.description, style: DESC_STYLE });
    desc.anchor.set(0.5, 0);
    desc.x = CARD_W / 2;
    desc.y = 78;
    c.addChild(desc);
  }

  // Separator line
  const sepY = CARD_H - 36;
  const sep = new Graphics();
  sep.moveTo(20, sepY).lineTo(CARD_W - 20, sepY).stroke({ color: playable ? borderColor : 0x444444, width: 0.5 });
  c.addChild(sep);

  // Type label + target icon (bottom)
  const icon = targetIcon(def.targetType);
  const typeLabel = TYPE_LABELS[def.cardType] ?? '?';
  const typeStr = icon ? `${icon} ${typeLabel}` : typeLabel;
  const typeText = new Text({ text: typeStr, style: TYPE_STYLE });
  typeText.anchor.set(0.5, 0);
  typeText.x = CARD_W / 2;
  typeText.y = sepY + 4;
  c.addChild(typeText);

  // Keyword badges (bottom-right area)
  const keywords: string[] = [];
  if (def.exhaust) keywords.push('消耗');
  if (def.ethereal) keywords.push('虚无');
  if (def.retain) keywords.push('保留');
  if (def.innate) keywords.push('固有');
  if (keywords.length > 0) {
    const kwText = new Text({
      text: keywords.join(' '),
      style: new TextStyle({ fontSize: 8, fill: 0xffaa00, fontFamily: 'Arial, sans-serif' }),
    });
    kwText.anchor.set(0.5, 0);
    kwText.x = CARD_W / 2;
    kwText.y = sepY - 14;
    c.addChild(kwText);
  }

  return c;
}
