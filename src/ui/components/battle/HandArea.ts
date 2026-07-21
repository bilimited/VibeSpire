import { Container, Text, TextStyle } from 'pixi.js';
import type { CardInstance } from '../../../card/instance';
import { CardContainer } from './CardContainer';
import { COLORS } from '../colors';
import { CARD, REGIONS, DESIGN_W, TYPO } from '../../layout';
import { EasingFunctions, tween, type UIAnimationClip } from '../../animation/UIAnimationQueue';

/** Renders the player's hand as overlapping cards. */
export class HandArea extends Container {
  private cardContainers: CardContainer[] = [];
  private cardViews = new Map<CardInstance, CardContainer>();
  private emptyMessage: Text | null = null;

  /** Called when a playable card is clicked. Set by BattleScene. */
  onCardClick: ((card: CardInstance) => void) | null = null;

  constructor() {
    super();
    this.x = 0;
    this.y = REGIONS.hand.y;
  }

  refresh(cards: CardInstance[], playerEnergy: number): void {
    this.syncCards(cards, playerEnergy);
    const targets = this.calculateLayout();
    for (const [cc, target] of targets) {
      cc.x = target.x;
      cc.y = target.y;
    }
    this.updateEmptyMessage(cards.length === 0);
  }

  getCardScreenPosition(card: CardInstance): { x: number; y: number } | null {
    const view = this.cardViews.get(card);
    if (!view) return null;
    return { x: this.x + view.x, y: this.y + view.y };
  }

  removeCardView(card: CardInstance): void {
    const view = this.cardViews.get(card);
    if (!view) return;
    this.cardViews.delete(card);
    this.cardContainers = this.cardContainers.filter((candidate) => candidate !== view);
    view.removeFromParent();
    view.destroy({ children: true });
  }

  createReconcileAnimation(
    cards: CardInstance[],
    playerEnergy: number,
    durationMs: number = 180,
    newCardOrigin?: { x: number; y: number },
  ): UIAnimationClip {
    let transitions: Array<{
      view: CardContainer;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      fromScale: number;
      fromAlpha: number;
    }> = [];

    return tween(durationMs, (progress) => {
      for (const transition of transitions) {
        transition.view.x = transition.fromX + (transition.toX - transition.fromX) * progress;
        transition.view.y = transition.fromY + (transition.toY - transition.fromY) * progress;
        transition.view.scale.set(transition.fromScale + (1 - transition.fromScale) * progress);
        transition.view.alpha = transition.fromAlpha + (1 - transition.fromAlpha) * progress;
      }
    }, {
      easing: EasingFunctions.easeInOutCubic,
      onStart: () => {
        const newViews = this.syncCards(cards, playerEnergy);
        if (newCardOrigin) {
          for (const view of newViews) {
            view.x = newCardOrigin.x - this.x;
            view.y = newCardOrigin.y - this.y;
            view.scale.set(0.35);
            view.alpha = 0.4;
          }
        }
        transitions = [...this.calculateLayout()].map(([view, target]) => ({
          view,
          fromX: view.x,
          fromY: view.y,
          toX: target.x,
          toY: target.y,
          fromScale: view.scale.x,
          fromAlpha: view.alpha,
        }));
        this.updateEmptyMessage(cards.length === 0);
      },
      onComplete: () => {
        for (const transition of transitions) {
          transition.view.x = transition.toX;
          transition.view.y = transition.toY;
          transition.view.scale.set(1);
          transition.view.alpha = 1;
        }
      },
    });
  }

  private syncCards(cards: CardInstance[], playerEnergy: number): Set<CardContainer> {
    const newViews = new Set<CardContainer>();
    const desired = new Set(cards);
    for (const [card, view] of this.cardViews) {
      if (desired.has(card)) continue;
      this.cardViews.delete(card);
      view.removeFromParent();
      view.destroy({ children: true });
    }

    for (const card of cards) {
      const playable = card.definition.playable && card.currentCost <= playerEnergy;
      let cc = this.cardViews.get(card);
      if (!cc) {
        cc = new CardContainer(card, playable);
        cc.onClick = (clickedCard) => this.onCardClick?.(clickedCard);
        this.cardViews.set(card, cc);
        this.addChild(cc);
        newViews.add(cc);
      } else {
        cc.setPlayable(playable);
      }
    }
    this.cardContainers = cards
      .map((card) => this.cardViews.get(card))
      .filter((view): view is CardContainer => view !== undefined);
    return newViews;
  }

  private updateEmptyMessage(show: boolean): void {
    if (show && !this.emptyMessage) {
      this.emptyMessage = new Text({
        text: '(手牌为空)',
        style: new TextStyle({ ...TYPO.handEmpty, fill: COLORS.textDim }),
      });
      this.emptyMessage.anchor.set(0.5);
      this.emptyMessage.x = DESIGN_W / 2;
      this.emptyMessage.y = 60;
      this.addChild(this.emptyMessage);
    } else if (!show && this.emptyMessage) {
      this.emptyMessage.removeFromParent();
      this.emptyMessage.destroy();
      this.emptyMessage = null;
    }
  }

  /** Update playability after energy changes without rebuilding. */
  updatePlayability(playerEnergy: number): void {
    for (const cc of this.cardContainers) {
      const playable = cc.card.definition.playable && cc.card.currentCost <= playerEnergy;
      cc.setPlayable(playable);
    }
  }

  private calculateLayout(): Map<CardContainer, { x: number; y: number }> {
    const result = new Map<CardContainer, { x: number; y: number }>();
    const count = this.cardContainers.length;
    if (count === 0) return result;

    const { maxWidth, minOverlap } = REGIONS.hand;

    // Calculate overlap so cards fit within maxWidth
    const cardW = CARD.w;
    const totalRaw = count * cardW;
    const overlap = totalRaw > maxWidth
      ? (totalRaw - maxWidth) / (count - 1)
      : minOverlap;

    const totalWidth = count === 1
      ? cardW
      : cardW + (cardW - overlap) * (count - 1);

    const startX = (DESIGN_W - totalWidth) / 2;

    for (let i = 0; i < count; i++) {
      const cc = this.cardContainers[i]!;
      result.set(cc, { x: startX + i * (cardW - overlap), y: 0 });
    }
    return result;
  }

  setInteractionEnabled(enabled: boolean): void {
    this.eventMode = enabled ? 'passive' : 'none';
  }
}
