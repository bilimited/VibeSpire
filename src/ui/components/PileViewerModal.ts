import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';
import { CARD_W, CARD_H, createCardGraphic } from './CardRenderer';
import { PILE_VIEWER, DESIGN_W, DESIGN_H, OVERLAY_ALPHAS, TYPO, centerX, centerY } from '../layout';
import type { CardInstance } from '../../card/instance';

const TITLE_STYLE = new TextStyle({ ...TYPO.title, fill: COLORS.textPrimary });
const COUNT_STYLE = new TextStyle({ ...TYPO.subtitle, fill: COLORS.textDim });
const EMPTY_STYLE = new TextStyle({ ...TYPO.subtitle, fill: COLORS.textDim, fontSize: 20 });

/**
 * Full-screen modal that displays cards in a pile as a non-interactive grid.
 * Click the dark overlay background or press Escape to dismiss.
 */
export class PileViewerModal extends Container {
  /** The semi-transparent overlay that covers the whole screen. */
  private overlay: Graphics;

  /** The centered panel that holds the card grid. */
  private panel: Graphics;

  /** Title text (pile name). */
  private titleText: Text;

  /** Count text (e.g., "共 8 张"). */
  private countText: Text;

  /** Container holding the card graphics. Cleared on each show(). */
  private cardArea: Container;

  /** "（空）" text shown when the pile has no cards. */
  private emptyText: Text;

  constructor() {
    super();
    this.visible = false;

    // ── Dark overlay (click to dismiss) ──
    this.overlay = new Graphics();
    this.overlay.eventMode = 'static';
    this.overlay.on('pointerdown', () => this.hide());
    this.addChild(this.overlay);

    // ── Panel (interactive to block click-through) ──
    this.panel = new Graphics();
    this.panel.eventMode = 'static';
    this.panel.on('pointerdown', (e) => e.stopPropagation());
    this.addChild(this.panel);

    // ── Title ──
    this.titleText = new Text({ text: '', style: TITLE_STYLE });
    this.titleText.anchor.set(0.5, 0);
    this.addChild(this.titleText);

    // ── Count ──
    this.countText = new Text({ text: '', style: COUNT_STYLE });
    this.countText.anchor.set(0.5, 0);
    this.addChild(this.countText);

    // ── Card area ──
    this.cardArea = new Container();
    this.addChild(this.cardArea);

    // ── Empty text ──
    this.emptyText = new Text({ text: '（空）', style: EMPTY_STYLE });
    this.emptyText.anchor.set(0.5);
    this.emptyText.visible = false;
    this.addChild(this.emptyText);
  }

  get isOpen(): boolean {
    return this.visible;
  }

  /** Show the pile viewer with the given cards. */
  show(cards: CardInstance[], title: string): void {
    // Clear previous card graphics
    this.cardArea.removeChildren();
    this.emptyText.visible = false;

    this.titleText.text = title;
    this.countText.text = `共 ${cards.length} 张`;

    const { w: PANEL_W, h: PANEL_H, radius, cardsPerRow, cardGap } = PILE_VIEWER;
    const px = centerX(PANEL_W);
    const py = centerY(PANEL_H);

    // Draw overlay
    this.overlay.clear();
    this.overlay.rect(0, 0, DESIGN_W, DESIGN_H).fill({ color: 0x000000, alpha: OVERLAY_ALPHAS.pileViewer });

    // Draw panel background
    this.panel.clear();
    this.panel.roundRect(0, 0, PANEL_W, PANEL_H, radius).fill(COLORS.panelBg);
    this.panel.roundRect(0, 0, PANEL_W, PANEL_H, radius).stroke({
      color: COLORS.panelBorder,
      width: 2,
    });
    this.panel.x = px;
    this.panel.y = py;

    // Position title and count
    this.titleText.x = px + PANEL_W / 2;
    this.titleText.y = py + 14;
    this.countText.x = px + PANEL_W / 2;
    this.countText.y = py + 40;

    // Card grid
    if (cards.length === 0) {
      this.emptyText.x = px + PANEL_W / 2;
      this.emptyText.y = py + PANEL_H / 2;
      this.emptyText.visible = true;
    } else {
      // Calculate grid start position (centered within panel)
      const totalRowWidth = cardsPerRow * CARD_W + (cardsPerRow - 1) * cardGap;
      const startX = px + (PANEL_W - totalRowWidth) / 2;
      const gridTop = py + 62;

      for (let i = 0; i < cards.length; i++) {
        const card = cards[i]!;
        const col = i % cardsPerRow;
        const row = Math.floor(i / cardsPerRow);

        const cardGraphic = createCardGraphic(
          card.definition,
          card.currentCost,
          true,
        );
        cardGraphic.x = startX + col * (CARD_W + cardGap);
        cardGraphic.y = gridTop + row * (CARD_H + cardGap);
        this.cardArea.addChild(cardGraphic);
      }
    }

    this.visible = true;
  }

  /** Hide the pile viewer. */
  hide(): void {
    this.visible = false;
  }
}
