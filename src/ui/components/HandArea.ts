import { Container, Text, TextStyle } from 'pixi.js';
import type { CardInstance } from '../../card/instance';
import { CardContainer } from './CardContainer';
import { CARD_W } from './CardRenderer';
import { COLORS } from './colors';
import { REGIONS, DESIGN_W, TYPO } from '../layout';

/** Renders the player's hand as overlapping cards. */
export class HandArea extends Container {
  private cardContainers: CardContainer[] = [];

  /** Called when a playable card is clicked. Set by BattleScene. */
  onCardClick: ((card: CardInstance) => void) | null = null;

  constructor() {
    super();
    this.x = 0;
    this.y = REGIONS.hand.y;
  }

  refresh(cards: CardInstance[], playerEnergy: number): void {
    // Rebuild all card containers
    this.removeChildren();
    this.cardContainers = [];

    for (const card of cards) {
      const playable = card.definition.playable && card.currentCost <= playerEnergy;
      const cc = new CardContainer(card, playable);
      cc.onClick = (c) => {
        if (this.onCardClick) this.onCardClick(c);
      };
      this.addChild(cc);
      this.cardContainers.push(cc);
    }

    this.applyLayout();

    // Empty hand message
    if (cards.length === 0) {
      const msg = new Text({
        text: '(手牌为空)',
        style: new TextStyle({ ...TYPO.handEmpty, fill: COLORS.textDim }),
      });
      msg.anchor.set(0.5);
      msg.x = DESIGN_W / 2;
      msg.y = 60;
      this.addChild(msg);
    }
  }

  /** Update playability after energy changes without rebuilding. */
  updatePlayability(playerEnergy: number): void {
    for (const cc of this.cardContainers) {
      const playable = cc.card.definition.playable && cc.card.currentCost <= playerEnergy;
      cc.setPlayable(playable);
    }
  }

  private applyLayout(): void {
    const count = this.cardContainers.length;
    if (count === 0) return;

    const { maxWidth, minOverlap } = REGIONS.hand;

    // Calculate overlap so cards fit within maxWidth
    const totalRaw = count * CARD_W;
    const overlap = totalRaw > maxWidth
      ? (totalRaw - maxWidth) / (count - 1)
      : minOverlap;

    const totalWidth = count === 1
      ? CARD_W
      : CARD_W + (CARD_W - overlap) * (count - 1);

    const startX = (DESIGN_W - totalWidth) / 2;

    for (let i = 0; i < count; i++) {
      const cc = this.cardContainers[i]!;
      cc.x = startX + i * (CARD_W - overlap);
      cc.y = 0;
    }
  }
}
