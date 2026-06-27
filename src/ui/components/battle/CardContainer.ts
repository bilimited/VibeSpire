import { Container } from 'pixi.js';
import type { CardInstance } from '../../../card/instance';
import { createCardGraphic } from './CardRenderer';
import { HOVER } from '../../layout';

/** Interactive card wrapper. Adds hover/click behavior to the static card graphic. */
export class CardContainer extends Container {
  readonly card: CardInstance;
  private _playable: boolean;
  private _hovered = false;
  private _selected = false;
  private cardGraphic: Container | null = null;

  onClick: ((card: CardInstance) => void) | null = null;

  constructor(card: CardInstance, playable: boolean) {
    super();
    this.card = card;
    this._playable = playable;

    this.eventMode = 'static';
    this.cursor = playable ? 'pointer' : 'default';

    this.on('pointerover', () => this.setHovered(true));
    this.on('pointerout', () => this.setHovered(false));
    this.on('pointerdown', (e) => {
      e.stopPropagation();
      if (this._playable && this.onClick) {
        this.onClick(this.card);
      }
    });

    this.rebuildGraphic();
  }

  /** Update cost/playability after energy changes. */
  setPlayable(playable: boolean): void {
    if (this._playable === playable) return;
    this._playable = playable;
    this.cursor = playable ? 'pointer' : 'default';
    this.rebuildGraphic();
  }

  setHovered(hovered: boolean): void {
    if (!this._playable) return;
    this._hovered = hovered;
    if (hovered) {
      this.scale.set(HOVER.scale);
      this.y += HOVER.liftY;
      if (this.parent) this.parent.setChildIndex(this, this.parent.children.length - 1);
    } else {
      this.scale.set(1);
      this.y -= HOVER.liftY;
    }
  }

  setSelected(selected: boolean): void {
    this._selected = selected;
    this.alpha = selected ? 0.6 : 1;
  }

  private rebuildGraphic(): void {
    if (this.cardGraphic) {
      this.removeChild(this.cardGraphic);
    }
    this.cardGraphic = createCardGraphic(
      this.card.definition,
      this.card.currentCost,
      this._playable,
    );
    this.addChild(this.cardGraphic);
  }
}
