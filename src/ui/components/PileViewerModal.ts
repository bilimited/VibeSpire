import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';
import { CARD_W, CARD_H, createCardGraphic } from './CardRenderer';
import type { CardInstance } from '../../card/instance';

const OVERLAY_ALPHA = 0.7;
const PANEL_W = 700;
const PANEL_H = 500;
const PANEL_RADIUS = 10;
const CARDS_PER_ROW = 5;
const CARD_GAP = 14;

const TITLE_STYLE = new TextStyle({
  fontSize: 18,
  fill: COLORS.textPrimary,
  fontFamily: 'Arial, sans-serif',
  fontWeight: 'bold',
});

const COUNT_STYLE = new TextStyle({
  fontSize: 14,
  fill: COLORS.textDim,
  fontFamily: 'Arial, sans-serif',
});

const EMPTY_STYLE = new TextStyle({
  fontSize: 20,
  fill: COLORS.textDim,
  fontFamily: 'Arial, sans-serif',
});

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

    // Position the panel (centered)
    const px = (1280 - PANEL_W) / 2;
    const py = (720 - PANEL_H) / 2;

    // Draw overlay
    this.overlay.clear();
    this.overlay.rect(0, 0, 1280, 720).fill({ color: 0x000000, alpha: OVERLAY_ALPHA });

    // Draw panel background
    this.panel.clear();
    this.panel.roundRect(0, 0, PANEL_W, PANEL_H, PANEL_RADIUS).fill(COLORS.panelBg);
    this.panel.roundRect(0, 0, PANEL_W, PANEL_H, PANEL_RADIUS).stroke({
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
      const totalRowWidth = CARDS_PER_ROW * CARD_W + (CARDS_PER_ROW - 1) * CARD_GAP;
      const startX = px + (PANEL_W - totalRowWidth) / 2;
      const gridTop = py + 62;

      for (let i = 0; i < cards.length; i++) {
        const card = cards[i]!;
        const col = i % CARDS_PER_ROW;
        const row = Math.floor(i / CARDS_PER_ROW);

        const cardGraphic = createCardGraphic(
          card.definition,
          card.currentCost,
          true,
        );
        cardGraphic.x = startX + col * (CARD_W + CARD_GAP);
        cardGraphic.y = gridTop + row * (CARD_H + CARD_GAP);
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
