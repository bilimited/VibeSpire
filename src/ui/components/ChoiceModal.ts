import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './colors';
import { PromptType, type PlayerPrompt, type ChoiceResult } from '../../core/prompt';
import { CardZone } from '../../card/enums';
import type { CardInstance } from '../../card/instance';
import { CardContainer } from './CardContainer';
import { CARD_W, CARD_H } from './CardRenderer';

const OVERLAY_ALPHA = 0.75;
const PANEL_W = 660;
const PANEL_H = 440;
const TITLE_STYLE = new TextStyle({ fontSize: 18, fill: COLORS.textPrimary, fontFamily: 'Arial, sans-serif', fontWeight: 'bold' });
const COUNT_STYLE = new TextStyle({ fontSize: 14, fill: COLORS.textGold, fontFamily: 'Arial, sans-serif' });
const BTN_STYLE = new TextStyle({ fontSize: 15, fill: 0xffffff, fontFamily: 'Arial, sans-serif' });

const ZONE_NAMES: Record<string, string> = {
  [PromptType.CHOOSE_FROM_HAND]: '手牌',
  [PromptType.CHOOSE_FROM_DRAW_PILE]: '抽牌堆',
  [PromptType.CHOOSE_FROM_DISCARD]: '弃牌堆',
  [PromptType.CHOOSE_FROM_EXHAUST]: '消耗堆',
};

/** Full-screen modal for card selection (PendingChoiceAction). */
export class ChoiceModal extends Container {
  private overlay: Graphics;
  private panel: Graphics;
  private titleText: Text;
  private countText: Text;
  private cardArea: Container;
  private confirmBtn: Container;
  private confirmBtnBg: Graphics;
  private confirmBtnLabel: Text;
  private cancelBtn: Container | null = null;

  private currentPrompt: PlayerPrompt | null = null;
  private availableCards: CardInstance[] = [];
  private selectedIndices = new Set<number>();
  private resolveFn: ((result: ChoiceResult) => void) | null = null;

  constructor() {
    super();
    this.visible = false;

    // Dark overlay
    this.overlay = new Graphics();
    this.overlay.eventMode = 'static'; // blocks clicks through
    this.addChild(this.overlay);

    // Panel
    this.panel = new Graphics();
    this.addChild(this.panel);

    // Title
    this.titleText = new Text({ text: '', style: TITLE_STYLE });
    this.titleText.anchor.set(0.5, 0);
    this.addChild(this.titleText);

    // Selection count
    this.countText = new Text({ text: '', style: COUNT_STYLE });
    this.countText.anchor.set(0.5, 0);
    this.addChild(this.countText);

    // Card grid area
    this.cardArea = new Container();
    this.addChild(this.cardArea);

    // Confirm button
    this.confirmBtnBg = new Graphics();
    this.confirmBtnLabel = new Text({ text: '确认', style: BTN_STYLE });
    this.confirmBtnLabel.anchor.set(0.5);
    this.confirmBtn = new Container();
    this.confirmBtn.addChild(this.confirmBtnBg);
    this.confirmBtn.addChild(this.confirmBtnLabel);
    this.confirmBtn.eventMode = 'static';
    this.confirmBtn.cursor = 'pointer';
    this.confirmBtn.on('pointerdown', (e) => {
      e.stopPropagation();
      this.confirm();
    });
    this.addChild(this.confirmBtn);
  }

  /** Show the choice UI and return a Promise that resolves when confirmed. */
  showPrompt(prompt: PlayerPrompt): Promise<ChoiceResult> {
    this.currentPrompt = prompt;
    this.selectedIndices.clear();

    // Get available cards
    const zone = this.promptZoneToCardZone(prompt.promptType);
    const cards = [...prompt.source.getCardsInZone(zone)];
    this.availableCards = prompt.filter
      ? cards.filter(prompt.filter)
      : cards;

    // Build UI
    this.rebuildUI(prompt);

    // Layout with canvas size (1280x720 logical)
    this.layout(1280, 720);

    this.visible = true;

    return new Promise<ChoiceResult>((resolve) => {
      this.resolveFn = resolve;
    });
  }

  // ── Card selection ───────────────────────────────────────

  private toggleCard(index: number): void {
    if (!this.currentPrompt) return;

    if (this.selectedIndices.has(index)) {
      this.selectedIndices.delete(index);
    } else {
      // If max reached, remove oldest selection
      if (this.selectedIndices.size >= this.currentPrompt.maxChoices) {
        const first = this.selectedIndices.values().next().value;
        if (first !== undefined) this.selectedIndices.delete(first);
      }
      this.selectedIndices.add(index);
    }

    this.updateSelectionVisual();
  }

  private updateSelectionVisual(): void {
    // Update card alpha for visual feedback.
    // Use availableCards.indexOf() to resolve the correct index, because
    // CardContainer.setHovered() reorders the display list (moves hovered
    // cards to the top), so children[] position ≠ availableCards position.
    for (let i = 0; i < this.cardArea.children.length; i++) {
      const child = this.cardArea.children[i] as CardContainer;
      const cardIdx = this.availableCards.indexOf(child.card);
      child.setSelected(cardIdx >= 0 && this.selectedIndices.has(cardIdx));
    }

    // Update count text
    if (this.currentPrompt) {
      const p = this.currentPrompt;
      this.countText.text = `已选: ${this.selectedIndices.size}/${p.maxChoices}` +
        (p.minChoices > 0 ? ` (最少 ${p.minChoices} 张)` : '');
    }

    // Enable/disable confirm button
    const canConfirm = this.currentPrompt
      ? this.selectedIndices.size >= this.currentPrompt.minChoices &&
        this.selectedIndices.size <= this.currentPrompt.maxChoices
      : false;
    this.drawButton(this.confirmBtnBg, this.confirmBtnLabel, '确认', canConfirm);
  }

  private confirm(): void {
    if (!this.currentPrompt || !this.resolveFn) return;

    const { minChoices, maxChoices } = this.currentPrompt;
    if (
      this.selectedIndices.size < minChoices ||
      this.selectedIndices.size > maxChoices
    ) {
      return; // Can't confirm yet
    }

    const chosen: CardInstance[] = [];
    for (const idx of this.selectedIndices) {
      const card = this.availableCards[idx];
      if (card) chosen.push(card);
    }

    const result: ChoiceResult = {
      prompt: this.currentPrompt,
      chosenCards: chosen,
    };

    this.resolveFn(result);
    this.resolveFn = null;
    this.visible = false;
    this.cardArea.removeChildren();
  }

  private cancel(): void {
    if (!this.currentPrompt || !this.resolveFn) return;

    const result: ChoiceResult = {
      prompt: this.currentPrompt,
      chosenCards: [],
    };

    this.resolveFn(result);
    this.resolveFn = null;
    this.visible = false;
    this.cardArea.removeChildren();
  }

  // ── UI build & layout ────────────────────────────────────

  private rebuildUI(prompt: PlayerPrompt): void {
    this.cardArea.removeChildren();

    const zoneName = ZONE_NAMES[prompt.promptType] ?? '?';
    this.titleText.text = `${prompt.message} [${zoneName}]`;

    // Create card containers
    for (const card of this.availableCards) {
      const cc = new CardContainer(card, true); // always playable in choice context
      cc.eventMode = 'static';
      cc.cursor = 'pointer';
      cc.off('pointerdown');
      cc.on('pointerdown', (e) => {
        e.stopPropagation();
        const idx = this.availableCards.indexOf(card);
        this.toggleCard(idx);
      });
      this.cardArea.addChild(cc);
    }

    this.updateSelectionVisual();

    // Cancel button (only if minChoices === 0)
    if (prompt.minChoices === 0) {
      if (!this.cancelBtn) {
        const bg = new Graphics();
        const label = new Text({ text: '跳过', style: BTN_STYLE });
        label.anchor.set(0.5);
        this.cancelBtn = new Container();
        this.cancelBtn.addChild(bg);
        this.cancelBtn.addChild(label);
        this.cancelBtn.eventMode = 'static';
        this.cancelBtn.cursor = 'pointer';
        this.cancelBtn.on('pointerdown', (e) => {
          e.stopPropagation();
          this.cancel();
        });
        this.addChild(this.cancelBtn);
      }
      this.cancelBtn.visible = true;
    } else if (this.cancelBtn) {
      this.cancelBtn.visible = false;
    }
  }

  private layout(cw: number, _ch: number): void {
    // Overlay covers full canvas
    this.overlay.clear();
    this.overlay.rect(0, 0, cw, 720).fill({ color: 0x000000, alpha: OVERLAY_ALPHA });

    // Panel centered
    const px = (cw - PANEL_W) / 2;
    const py = (720 - PANEL_H) / 2;

    this.panel.clear();
    this.panel.roundRect(px, py, PANEL_W, PANEL_H, 10).fill(COLORS.panelBg);
    this.panel.roundRect(px, py, PANEL_W, PANEL_H, 10).stroke({ color: COLORS.panelBorder, width: 2 });

    this.titleText.x = px + PANEL_W / 2;
    this.titleText.y = py + 14;

    this.countText.x = px + PANEL_W / 2;
    this.countText.y = py + 38;

    // Card grid (max 4 per row, 2 rows)
    const cardsPerRow = 4;
    const cardGap = 12;
    const gridStartX = px + (PANEL_W - cardsPerRow * CARD_W - (cardsPerRow - 1) * cardGap) / 2;
    const gridStartY = py + 60;

    this.cardArea.x = gridStartX;
    this.cardArea.y = gridStartY;

    for (let i = 0; i < this.cardArea.children.length; i++) {
      const cc = this.cardArea.children[i] as CardContainer;
      const col = i % cardsPerRow;
      const row = Math.floor(i / cardsPerRow);
      cc.x = col * (CARD_W + cardGap);
      cc.y = row * (CARD_H + cardGap);
    }

    // Confirm button
    const btnW = 100;
    const btnH = 36;
    const btnX = px + PANEL_W - btnW - 20;
    const btnY = py + PANEL_H - btnH - 16;
    this.confirmBtn.x = btnX;
    this.confirmBtn.y = btnY;
    this.drawButton(this.confirmBtnBg, this.confirmBtnLabel, '确认',
      this.selectedIndices.size >= (this.currentPrompt?.minChoices ?? 0));

    // Cancel button
    if (this.cancelBtn) {
      this.cancelBtn.x = btnX - 120;
      this.cancelBtn.y = btnY;
      this.drawButton(
        this.cancelBtn.children[0] as Graphics,
        this.cancelBtn.children[1] as Text,
        '跳过', true,
      );
    }
  }

  private drawButton(bg: Graphics, label: Text, text: string, enabled: boolean): void {
    const w = 100;
    const h = 36;
    bg.clear();
    bg.roundRect(0, 0, w, h, 6).fill(enabled ? COLORS.button.bg : 0x333333);
    bg.roundRect(0, 0, w, h, 6).stroke({ color: enabled ? COLORS.panelBorder : 0x444444, width: 1 });
    label.text = text;
    label.x = w / 2;
    label.y = h / 2;
    label.alpha = enabled ? 1 : 0.4;
    (bg.parent as Container).eventMode = enabled ? 'static' : 'none';
    (bg.parent as Container).cursor = enabled ? 'pointer' : 'default';
  }

  // ── Helpers ──────────────────────────────────────────────

  private promptZoneToCardZone(pt: PromptType): CardZone {
    switch (pt) {
      case PromptType.CHOOSE_FROM_HAND:     return CardZone.HAND;
      case PromptType.CHOOSE_FROM_DRAW_PILE: return CardZone.DRAW_PILE;
      case PromptType.CHOOSE_FROM_DISCARD:  return CardZone.DISCARD_PILE;
      case PromptType.CHOOSE_FROM_EXHAUST:  return CardZone.EXHAUST_PILE;
      default: throw new Error(`Unknown prompt type: ${pt}`);
    }
  }
}
