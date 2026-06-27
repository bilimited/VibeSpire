import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from '../colors';
import { CardType, TargetType } from '../../../card/enums';
import type { CardDefinition } from '../../../card/definition';
import { CARD, TYPO, HOVER } from '../../layout';

const TEXT_PAD = 16; // horizontal padding inside card for word-wrap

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
    case TargetType.ALL_ENEMIES: return '→→';
    case TargetType.RANDOM_ENEMY: return '?';
    case TargetType.NONE: return '';
  }
}

/** Creates a static card graphic from a CardDefinition.
 *  TextStyle objects are created inside the function (not at module scope)
 *  so they pick up the current UI_SCALE via getter properties on CARD/TYPO. */
export function createCardGraphic(
  def: CardDefinition,
  cost: number,
  playable: boolean,
): Container {
  const c = new Container();
  const colors = cardColors(def.cardType);

  // ── Styles (created per-call to capture current UI_SCALE) ──
  const costStyle = new TextStyle({ ...TYPO.cardCost, fill: 0xffffff });
  const nameStyle = new TextStyle({
    ...TYPO.cardName, fill: 0xffffff,
    wordWrap: true, wordWrapWidth: CARD.w - TEXT_PAD, align: 'center',
  });
  const descStyle = new TextStyle({
    ...TYPO.cardDesc, fill: 0xcccccc,
    wordWrap: true, wordWrapWidth: CARD.w - TEXT_PAD, align: 'center',
  });
  const typeStyle = new TextStyle({ ...TYPO.cardType, fill: 0x888899 });

  // Card background (rounded rect)
  const bg = new Graphics();
  const fillColor = playable ? colors.fill : 0x1a1a1a;
  const borderColor = playable ? colors.border : 0x444444;
  bg.roundRect(0, 0, CARD.w, CARD.h, CARD.radius).fill(fillColor);
  bg.roundRect(0, 0, CARD.w, CARD.h, CARD.radius).stroke({ color: borderColor, width: 1.5 });
  c.addChild(bg);

  if (!playable) {
    c.alpha = HOVER.unplayableAlpha;
  }

  // Cost badge (circle, top-left)
  const { x: costX, y: costY, r: costR } = CARD.cost;
  const costBg = new Graphics();
  costBg.circle(costX, costY, costR).fill(playable ? 0x1a1a2e : 0x333333);
  costBg.circle(costX, costY, costR).stroke({ color: playable ? borderColor : 0x555555, width: 1 });
  c.addChild(costBg);

  const costText = new Text({ text: String(cost), style: costStyle });
  costText.anchor.set(0.5);
  costText.x = costX;
  costText.y = costY;
  c.addChild(costText);

  // Card name (below cost badge, centered)
  const name = new Text({ text: def.name, style: nameStyle });
  name.anchor.set(0.5, 0);
  name.x = CARD.w / 2;
  name.y = CARD.nameY;
  c.addChild(name);

  // Description (centered in middle area)
  if (def.description) {
    const desc = new Text({ text: def.description, style: descStyle });
    desc.anchor.set(0.5, 0);
    desc.x = CARD.w / 2;
    desc.y = CARD.descY;
    c.addChild(desc);
  }

  // Separator line
  const sepY = CARD.h - CARD.sepFromBottom;
  const sepMargin = 20;
  const sep = new Graphics();
  sep.moveTo(sepMargin, sepY).lineTo(CARD.w - sepMargin, sepY).stroke({ color: playable ? borderColor : 0x444444, width: 0.5 });
  c.addChild(sep);

  // Type label + target icon (bottom)
  const icon = targetIcon(def.targetType);
  const typeLabel = TYPE_LABELS[def.cardType] ?? '?';
  const typeStr = icon ? `${icon} ${typeLabel}` : typeLabel;
  const typeText = new Text({ text: typeStr, style: typeStyle });
  typeText.anchor.set(0.5, 0);
  typeText.x = CARD.w / 2;
  typeText.y = sepY + CARD.typeYOffset;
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
      style: new TextStyle({ ...TYPO.cardKeywords, fill: 0xffaa00 }),
    });
    kwText.anchor.set(0.5, 0);
    kwText.x = CARD.w / 2;
    kwText.y = sepY + CARD.keywordYOffset;
    c.addChild(kwText);
  }

  return c;
}
