import { Container, Text, TextStyle } from 'pixi.js';
import type { CardInstance } from '../../card/instance';
import { CardContainer } from './CardContainer';
import { CARD_W } from './CardRenderer';
import { COLORS } from './colors';

const HAND_Y = 570;
const MAX_HAND_WIDTH = 900; // pixels available for cards

/** Renders the player's hand as overlapping cards. */
export class HandArea extends Container {
  private cardContainers: CardContainer[] = [];

  /** Called when a playable card is clicked. Set by BattleScene. */
  onCardClick: ((card: CardInstance) => void) | null = null;

  constructor() {
    super();
    this.x = 0;
    this.y = HAND_Y;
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
        style: new TextStyle({ fontSize: 16, fill: COLORS.textDim, fontFamily: 'Arial, sans-serif' }),
      });
      msg.anchor.set(0.5);
      msg.x = 640;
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

    // Calculate overlap so cards fit within MAX_HAND_WIDTH
    const totalRaw = count * CARD_W;
    const overlap = totalRaw > MAX_HAND_WIDTH
      ? (totalRaw - MAX_HAND_WIDTH) / (count - 1)
      : 20; // minimum overlap of 20px when there's plenty of space

    const totalWidth = count === 1
      ? CARD_W
      : CARD_W + (CARD_W - overlap) * (count - 1);

    const startX = (1280 - totalWidth) / 2;

    for (let i = 0; i < count; i++) {
      const cc = this.cardContainers[i]!;
      cc.x = startX + i * (CARD_W - overlap);
      cc.y = 0;
    }
  }
}
