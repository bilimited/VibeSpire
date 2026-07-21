import { Container, Graphics } from 'pixi.js';
import { BattlePhase } from '../battle/state';
import { CardZone, TargetType } from '../card/enums';
import { BattleEngine } from '../battle/engine';
import type { GameContext } from '../core/context';
import type { CardInstance } from '../card/instance';
import type { Character } from '../character/base';
import { PlayerStats } from './components/battle/PlayerStats';
import { EnemyStats } from './components/battle/EnemyStats';
import { CompanionStats } from './components/battle/CompanionStats';
import { BattleLog } from './components/battle/BattleLog';
import { HandArea } from './components/battle/HandArea';
import { EndTurnButton } from './components/battle/EndTurnButton';
import { PileButton } from './components/battle/PileButton';
import { PileViewerModal } from './components/battle/PileViewerModal';
import { TargetOverlay } from './components/battle/TargetOverlay';
import { ChoiceModal } from './components/battle/ChoiceModal';
import { ContinueOverlay } from './components/battle/ContinueOverlay';
import { GameOverScreen } from './components/battle/GameOverScreen';
import { InventoryButton } from './components/battle/InventoryButton';
import { InventoryPanel } from './components/battle/InventoryPanel';
import type { InventoryPanelCallbacks } from './components/battle/InventoryPanel';
import type { PlayerPrompt, ChoiceResult } from '../core/prompt';
import { PromptType } from '../core/prompt';
import {
  CARD,
  DESIGN_W,
  REGIONS,
  ENEMY_PANEL,
  COMPANION_PANEL,
  PLAYER_STATS,
  INV_BTN,
} from './layout';
import { FloatingNumberManager } from './components/vfx/FloatingNumber';
import { ScreenShake } from './components/vfx/ScreenShake';
import { COLORS } from './components/colors';
import { getEquippedItems } from '../items/inventory_slots';
import { createCardGraphic } from './components/battle/CardRenderer';
import { UIAnimationQueue, type UIAnimationClip } from './animation/UIAnimationQueue';
import {
  snapshotCharacter,
  type CharacterVisualState,
} from './presentation/BattlePresentationTypes';


export type DirtyArea =
  | 'player_stats'
  | 'enemy_stats'
  | 'companion_stats'
  | 'hand'
  | 'log'
  | 'modal'
  | 'pile'
  | 'inventory';

export class BattleScene {
  readonly container: Container;
  readonly worldLayer: Container;
  readonly enemyArea: Container;
  readonly companionArea: Container;
  readonly playerArea: Container;
  readonly hudLayer: Container;
  readonly modalLayer: Container;

  private ctx: GameContext | null = null;
  private engine: BattleEngine | null = null;
  private dirtyFlags = new Set<DirtyArea>();
  private visualStates = new Map<Character, CharacterVisualState>();
  private engineCommandInFlight = false;
  private animationWasBusy = false;

  // Components
  private playerStats: PlayerStats;
  private enemyPanels: EnemyStats[] = [];
  private companionPanels: CompanionStats[] = [];
  private battleLog: BattleLog;
  private handArea: HandArea;
  private endTurnBtn: EndTurnButton;
  private drawPileBtn: PileButton;
  private discardPileBtn: PileButton;
  private exhaustPileBtn: PileButton;
  private pileViewerModal: PileViewerModal;
  private targetOverlay: TargetOverlay;
  private choiceModal: ChoiceModal;
  private continueOverlay: ContinueOverlay;
  private gameOverScreen: GameOverScreen;
  private inventoryBtn: InventoryButton;
  private inventoryPanel: InventoryPanel;

  // Highlight overlay for active character during pause
  private highlightGfx: Graphics;

  // FX layer (floating damage numbers, above everything)
  readonly fxLayer: Container;
  readonly floatingNumbers: FloatingNumberManager;
  readonly screenShake: ScreenShake;
  readonly animations: UIAnimationQueue;

  // Interaction state
  private pendingCard: CardInstance | null = null;

  // Lifecycle: saved references for teardown
  private keydownHandler: ((e: KeyboardEvent) => void) | null = null;
  private unsubscribeLog: (() => void) | null = null;

  constructor() {
    this.container = new Container();
    this.worldLayer = new Container();

    this.enemyArea = new Container();
    this.enemyArea.x = REGIONS.enemyArea.x;
    this.enemyArea.y = REGIONS.enemyArea.y;
    this.companionArea = new Container();
    this.companionArea.x = REGIONS.companionArea.x;
    this.companionArea.y = REGIONS.companionArea.y;
    this.playerArea = new Container();
    this.hudLayer = new Container();
    this.modalLayer = new Container();

    this.worldLayer.addChild(this.enemyArea);
    this.worldLayer.addChild(this.companionArea);
    this.worldLayer.addChild(this.playerArea);
    this.container.addChild(this.worldLayer);
    this.container.addChild(this.hudLayer);

    // Phase 3 components
    this.playerStats = new PlayerStats();
    this.playerArea.addChild(this.playerStats);

    this.battleLog = new BattleLog();
    this.hudLayer.addChild(this.battleLog);

    // Phase 4 component
    this.handArea = new HandArea();
    this.handArea.onCardClick = (card) => this.handleCardClick(card);
    this.playerArea.addChild(this.handArea);

    // Phase 5 components
    this.endTurnBtn = new EndTurnButton();
    this.endTurnBtn.onClick = () => this.handleEndTurn();
    this.hudLayer.addChild(this.endTurnBtn);

    // Pile viewer buttons
    const pb = REGIONS.pileButtons;
    this.drawPileBtn = new PileButton('抽牌堆');
    this.drawPileBtn.x = pb.x.draw;
    this.drawPileBtn.y = pb.y;
    this.drawPileBtn.onClick = () => this.showPile('draw');
    this.hudLayer.addChild(this.drawPileBtn);

    this.discardPileBtn = new PileButton('弃牌堆');
    this.discardPileBtn.x = pb.x.discard;
    this.discardPileBtn.y = pb.y;
    this.discardPileBtn.onClick = () => this.showPile('discard');
    this.hudLayer.addChild(this.discardPileBtn);

    this.exhaustPileBtn = new PileButton('消耗堆');
    this.exhaustPileBtn.x = pb.x.exhaust;
    this.exhaustPileBtn.y = pb.y;
    this.exhaustPileBtn.onClick = () => this.showPile('exhaust');
    this.hudLayer.addChild(this.exhaustPileBtn);

    // Pile viewer modal
    this.pileViewerModal = new PileViewerModal();
    this.modalLayer.addChild(this.pileViewerModal);

    this.targetOverlay = new TargetOverlay();
    this.targetOverlay.onTargetSelected = (target) => this.handleTargetSelected(target);
    this.targetOverlay.onCancel = () => this.cancelTargeting();
    this.modalLayer.addChild(this.targetOverlay);

    // Phase 6 components
    this.choiceModal = new ChoiceModal();
    this.modalLayer.addChild(this.choiceModal);

    this.continueOverlay = new ContinueOverlay();
    this.hudLayer.addChild(this.continueOverlay);

    // Inventory button
    this.inventoryBtn = new InventoryButton();
    this.inventoryBtn.x = REGIONS.pileButtons.x.exhaust + 100;
    this.inventoryBtn.y = REGIONS.pileButtons.y;
    this.inventoryBtn.onClick = () => this.toggleInventory();
    this.hudLayer.addChild(this.inventoryBtn);

    // Inventory panel (modal)
    this.inventoryPanel = new InventoryPanel();
    this.modalLayer.addChild(this.inventoryPanel);

    // Phase 7 component
    this.gameOverScreen = new GameOverScreen();
    this.modalLayer.addChild(this.gameOverScreen);

    // Highlight overlay (rendered above all panels)
    this.highlightGfx = new Graphics();
    this.worldLayer.addChild(this.highlightGfx);

    // FX layer (floating numbers, topmost)
    this.fxLayer = new Container();
    this.container.addChild(this.fxLayer);
    this.container.addChild(this.modalLayer);
    this.floatingNumbers = new FloatingNumberManager(this.fxLayer);
    this.screenShake = new ScreenShake(this.worldLayer);
    this.animations = new UIAnimationQueue();

    // Keyboard shortcuts
    this.setupKeyboard();
  }

  get gameCtx(): GameContext {
    if (!this.ctx) throw new Error('BattleScene: context not set');
    return this.ctx;
  }

  setContext(ctx: GameContext): void {
    this.ctx = ctx;
    this.visualStates.clear();
    this.visualStates.set(ctx.player, snapshotCharacter(ctx.player));
    for (const enemy of ctx.enemies) {
      this.visualStates.set(enemy, snapshotCharacter(enemy));
    }
    for (const companion of ctx.companions) {
      this.visualStates.set(companion, snapshotCharacter(companion));
    }

    // Subscribe to log entries for dirty-flag-driven re-render
    this.battleLog.setContext(ctx);
    this.unsubscribeLog = ctx.log.onEntry(() => this.markDirty('log'));
  }

  /** Must be called before any interaction. */
  setEngine(engine: BattleEngine): void {
    this.engine = engine;

    // Register prompt handler for PendingChoiceAction / WaitForContinueAction
    engine.setPromptHandler(async (prompt: PlayerPrompt): Promise<ChoiceResult> => {
      await this.animations.whenIdle();
      this.reconcilePresentation();
      if (prompt.promptType === PromptType.CONTINUE) {
        await this.continueOverlay.showPrompt(prompt.message);
        return { prompt, chosenCards: [] };
      }
      return this.choiceModal.showPrompt(prompt);
    });
  }

  markDirty(area: DirtyArea): void {
    this.dirtyFlags.add(area);
  }

  get isInteractionLocked(): boolean {
    return this.engineCommandInFlight || this.animations.isBusy;
  }

  update(deltaMs: number = 1000 / 60): void {
    if (!this.ctx) return;

    if (this.dirtyFlags.size > 0) {
      for (const flag of this.dirtyFlags) {
        switch (flag) {
          case 'player_stats':
            this.refreshPlayerStats();
            break;
          case 'enemy_stats':
            this.refreshEnemyStats();
            break;
          case 'companion_stats':
            this.refreshCompanionStats();
            break;
          case 'hand':
            this.refreshHand();
            break;
          case 'log':
            this.refreshLog();
            break;
          case 'modal':
            this.refreshModal();
            break;
          case 'pile':
            this.refreshPileButtons();
            break;
          case 'inventory':
            this.refreshInventory();
            break;
        }
      }
      this.dirtyFlags.clear();
    }

    this.animations.update(deltaMs);
    this.floatingNumbers.update(deltaMs);
    this.screenShake.update(deltaMs);

    if (this.animationWasBusy && !this.animations.isBusy) {
      this.reconcilePresentation();
    }
    this.animationWasBusy = this.animations.isBusy;

    // Update button enabled state based on current phase
    this.endTurnBtn.enabled =
      this.ctx.battle_state.isPlayerTurn && !this.isInteractionLocked;
    this.handArea.setInteractionEnabled(!this.isInteractionLocked);

    // Highlight active character panel during pause
    this.updateHighlight();
  }

  // ── Refresh implementations ──────────────────────────────

  /**
   * Resolve a character's screen-space center coordinates for floating
   * number placement. Returns null if the character is not on screen.
   */
  getCharacterCenter(character: Character): { x: number; y: number } | null {
    const ctx = this.ctx;
    if (!ctx) return null;

    // Player
    if (character === ctx.player) {
      return {
        x: REGIONS.playerStats.x + PLAYER_STATS.hpBar.w / 2,
        y: REGIONS.playerStats.y + PLAYER_STATS.hpBar.y + PLAYER_STATS.hpBar.h / 2,
      };
    }

    // Enemy
    const enemyIdx = ctx.enemies.findIndex((e) => e === character);
    if (enemyIdx >= 0) {
      return {
        x: REGIONS.enemyArea.x + enemyIdx * ENEMY_PANEL.gap + ENEMY_PANEL.w / 2,
        y: REGIONS.enemyArea.y + ENEMY_PANEL.h / 2,
      };
    }

    // Companion
    const compIdx = ctx.companions.findIndex((c) => c === character);
    if (compIdx >= 0) {
      return {
        x: REGIONS.companionArea.x + compIdx * COMPANION_PANEL.gap + COMPANION_PANEL.w / 2,
        y: REGIONS.companionArea.y + COMPANION_PANEL.h / 2,
      };
    }

    return null;
  }

  getCharacterDisplay(character: Character): Container | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    if (character === ctx.player) return this.playerStats;
    const enemyIndex = ctx.enemies.indexOf(character as any);
    if (enemyIndex >= 0) return this.enemyPanels[enemyIndex] ?? null;
    const companionIndex = ctx.companions.indexOf(character as any);
    if (companionIndex >= 0) return this.companionPanels[companionIndex] ?? null;
    return null;
  }

  getCharacterVisualState(character: Character): CharacterVisualState {
    return this.visualStates.get(character) ?? snapshotCharacter(character);
  }

  setCharacterVisualState(
    character: Character,
    state: CharacterVisualState,
  ): void {
    this.visualStates.set(character, state);
    if (!this.ctx) return;
    if (character === this.ctx.player) this.markDirty('player_stats');
    else if (this.ctx.enemies.includes(character as any)) this.markDirty('enemy_stats');
    else if (this.ctx.companions.includes(character as any)) this.markDirty('companion_stats');
  }

  createPlayedCardGhost(card: CardInstance): Container | null {
    const position = this.handArea.getCardScreenPosition(card);
    if (!position) return null;
    const ghost = createCardGraphic(card.definition, card.currentCost, true);
    ghost.x = position.x;
    ghost.y = position.y;
    this.fxLayer.addChild(ghost);
    this.handArea.removeCardView(card);
    return ghost;
  }

  getCardDestination(zone: CardZone): { x: number; y: number } {
    switch (zone) {
      case CardZone.EXHAUST_PILE:
        return { x: REGIONS.pileButtons.x.exhaust, y: REGIONS.pileButtons.y };
      case CardZone.REMOVED:
        return { x: DESIGN_W / 2, y: -CARD.h };
      default:
        return { x: REGIONS.pileButtons.x.discard, y: REGIONS.pileButtons.y };
    }
  }

  createHandReconcileAnimation(fromDrawPile: boolean = false): UIAnimationClip {
    if (!this.ctx) throw new Error('BattleScene: context not set');
    return this.handArea.createReconcileAnimation(
      [...this.ctx.player.hand],
      this.ctx.player.energy,
      180,
      fromDrawPile
        ? { x: REGIONS.pileButtons.x.draw, y: REGIONS.pileButtons.y }
        : undefined,
    );
  }

  async waitForPresentation(): Promise<void> {
    await this.animations.whenIdle();
    this.reconcilePresentation();
  }

  skipPresentation(): void {
    this.animations.finishAll();
    this.reconcilePresentation();
  }

  reconcilePresentation(): void {
    if (!this.ctx) return;
    this.visualStates.clear();
    this.visualStates.set(this.ctx.player, snapshotCharacter(this.ctx.player));
    for (const enemy of this.ctx.enemies) {
      this.visualStates.set(enemy, snapshotCharacter(enemy));
    }
    for (const companion of this.ctx.companions) {
      this.visualStates.set(companion, snapshotCharacter(companion));
    }
    this.markDirty('player_stats');
    this.markDirty('enemy_stats');
    this.markDirty('companion_stats');
    this.markDirty('hand');
    this.markDirty('pile');
  }

  private refreshPlayerStats(): void {
    const player = this.ctx!.player;
    this.playerStats.refresh(player, this.visualStates.get(player));
  }

  private refreshEnemyStats(): void {
    const enemies = this.ctx!.enemies;

    if (this.enemyPanels.length !== enemies.length) {
      this.enemyArea.removeChildren();
      this.enemyPanels = [];
      for (let i = 0; i < enemies.length; i++) {
        const panel = new EnemyStats(enemies[i]!);
        panel.x = i * ENEMY_PANEL.gap;
        panel.y = 0;
        this.enemyArea.addChild(panel);
        this.enemyPanels.push(panel);
      }
    }

    for (const panel of this.enemyPanels) {
      const index = this.enemyPanels.indexOf(panel);
      panel.refresh(this.visualStates.get(enemies[index]!));
    }
  }

  private refreshCompanionStats(): void {
    const companions = this.ctx!.companions;

    if (this.companionPanels.length !== companions.length) {
      this.companionArea.removeChildren();
      this.companionPanels = [];
      for (let i = 0; i < companions.length; i++) {
        const panel = new CompanionStats(companions[i]!);
        panel.x = i * COMPANION_PANEL.gap;
        panel.y = 0;
        this.companionArea.addChild(panel);
        this.companionPanels.push(panel);
      }
    }

    for (const panel of this.companionPanels) {
      const index = this.companionPanels.indexOf(panel);
      panel.refresh(this.visualStates.get(companions[index]!));
    }
  }

  /** Draw a gold highlight border around the character whose turn just
   *  finished when the game is paused (WaitForContinueAction). */
  private updateHighlight(): void {
    this.highlightGfx.clear();

    if (!this.ctx) return;

    const phase = this.ctx.battle_state.phase;
    if (phase !== BattlePhase.ENEMY_TURN && phase !== BattlePhase.COMPANION_TURN) {
      return;
    }

    if (!this.ctx.action_queue.hasPendingChoice) return;

    const prompt = this.ctx.action_queue.currentPendingPrompt;
    if (!prompt || prompt.promptType !== PromptType.CONTINUE) return;

    const source = prompt.source;

    // Check if source is an enemy
    const enemyIdx = this.ctx.enemies.indexOf(source as any);
    if (enemyIdx >= 0) {
      const x = REGIONS.enemyArea.x + enemyIdx * ENEMY_PANEL.gap;
      const y = REGIONS.enemyArea.y;
      this.highlightGfx.roundRect(x - 3, y - 3, ENEMY_PANEL.w + 6, ENEMY_PANEL.h + 6, 8)
        .stroke({ color: COLORS.highlightBorder, width: 3 });
      return;
    }

    // Check if source is a companion
    const compIdx = this.ctx.companions.indexOf(source as any);
    if (compIdx >= 0) {
      const x = REGIONS.companionArea.x + compIdx * COMPANION_PANEL.gap;
      const y = REGIONS.companionArea.y;
      this.highlightGfx.roundRect(x - 3, y - 3, COMPANION_PANEL.w + 6, COMPANION_PANEL.h + 6, 8)
        .stroke({ color: COLORS.highlightBorder, width: 3 });
      return;
    }
  }

  private refreshHand(): void {
    const ctx = this.ctx!;
    this.handArea.refresh(ctx.player.hand, ctx.player.energy);
  }

  private refreshLog(): void {
    this.battleLog.refresh();
  }

  private refreshPileButtons(): void {
    if (!this.ctx) return;
    const p = this.ctx.player;
    this.drawPileBtn.setCount(p.drawPile.length);
    this.discardPileBtn.setCount(p.discardPile.length);
    this.exhaustPileBtn.setCount(p.exhaustPile.length);
    this.exhaustPileBtn.visible = p.exhaustPile.length > 0;
  }

  private refreshInventory(): void {
    if (!this.ctx) return;
    const p = this.ctx.player;
    const inv = p.inventory;
    const count = inv.items.filter((s) => s !== null).length;
    this.inventoryBtn.setItemCount(count);
    this.inventoryPanel.refresh();
  }

  private toggleInventory(): void {
    if (!this.ctx || !this.engine) return;
    if (this.isInteractionLocked) return;
    // Only allow item use during player turn
    if (!this.ctx.battle_state.isPlayerTurn) return;
    if (this.inventoryPanel.isOpen) {
      this.inventoryPanel.hide();
      return;
    }
    const callbacks: InventoryPanelCallbacks = {
      onUseItem: (uid) => {
        this.inventoryPanel.hide();
        void this.useItem(uid);
      },
      onClose: () => {
        // Panel closed
      },
    };
    this.inventoryPanel.show(this.ctx.player.inventory, callbacks);
  }

  private showPile(pile: 'draw' | 'discard' | 'exhaust'): void {
    if (!this.ctx) return;
    if (this.isInteractionLocked) return;
    const player = this.ctx.player;
    let cards: CardInstance[];
    let title: string;
    switch (pile) {
      case 'draw':
        cards = player.drawPile;
        title = '抽牌堆';
        break;
      case 'discard':
        cards = player.discardPile;
        title = '弃牌堆';
        break;
      case 'exhaust':
        cards = player.exhaustPile;
        title = '消耗堆';
        break;
    }
    this.pileViewerModal.show(cards, title);
  }

  private refreshModal(): void {
    const ctx = this.ctx!;
    if (!ctx.battle_state.isBattleOver) return;

    const phase = ctx.battle_state.phase;
    if (phase === BattlePhase.VICTORY) {
      this.gameOverScreen.show('victory', ctx.battle_state.turnNumber);
    } else if (phase === BattlePhase.DEFEAT) {
      this.gameOverScreen.show('defeat', ctx.battle_state.turnNumber);
    }
  }

  // ── Card interaction ─────────────────────────────────────

  private handleCardClick(card: CardInstance): void {
    if (!this.ctx || !this.engine) return;
    if (this.isInteractionLocked) return;
    if (!this.ctx.battle_state.isPlayerTurn) return;
    if (!card.definition.playable) return;
    if (card.currentCost > this.ctx.player.energy) return;

    const tt = card.definition.targetType;

    // Cards that need enemy target selection
    if (tt === TargetType.SINGLE_ENEMY) {
      this.startTargeting(card);
      return;
    }

    // Direct play (SELF, ALL_ENEMIES, RANDOM_ENEMY, NONE)
    this.playCardDirect(card);
  }

  private startTargeting(card: CardInstance): void {
    this.pendingCard = card;
    const alive = this.ctx!.enemies.filter((e) => e.isAlive);
    if (alive.length === 0) return;
    if (alive.length === 1) {
      // Auto-select the only enemy
      this.handleTargetSelected(alive[0]!);
      return;
    }

    this.targetOverlay.show(alive);
    this.targetOverlay.layoutEnemyHighlights(
      REGIONS.enemyArea.x,
      REGIONS.enemyArea.y,
      this.ctx!.enemies.length,
    );

    // Dim the hand area
    this.handArea.alpha = 0.4;
  }

  private handleTargetSelected(target: Character): void {
    if (!this.pendingCard || !this.engine) return;
    this.targetOverlay.hide();
    this.handArea.alpha = 1;
    const card = this.pendingCard;
    this.pendingCard = null;
    this.playCardDirect(card, target);
  }

  private cancelTargeting(): void {
    this.pendingCard = null;
    this.targetOverlay.hide();
    this.handArea.alpha = 1;
  }

  private async playCardDirect(
    card: CardInstance,
    target: Character | null = null,
  ): Promise<void> {
    if (!this.engine || this.isInteractionLocked) return;
    this.engineCommandInFlight = true;
    try {
      await this.engine.playCard(card, target);
      await this.animations.whenIdle();
      this.reconcilePresentation();
    } catch (err) {
      console.error('Error playing card:', err);
    } finally {
      this.engineCommandInFlight = false;
    }
  }

  private async useItem(uid: string): Promise<void> {
    if (!this.engine || this.isInteractionLocked) return;
    this.engineCommandInFlight = true;
    try {
      this.engine.useItem(uid);
      await this.animations.whenIdle();
      this.reconcilePresentation();
      this.markDirty('inventory');
      this.markDirty('log');
    } finally {
      this.engineCommandInFlight = false;
    }
  }

  // ── End turn ─────────────────────────────────────────────

  private async handleEndTurn(): Promise<void> {
    if (!this.engine) return;
    if (!this.ctx!.battle_state.isPlayerTurn) return;
    if (this.isInteractionLocked) return;
    this.engineCommandInFlight = true;
    try {
      await this.engine.endPlayerTurn();
      await this.animations.whenIdle();
      this.reconcilePresentation();
    } finally {
      this.engineCommandInFlight = false;
    }
    // After endPlayerTurn returns, enemy turns have executed
    // (possibly with "continue" pauses between them) and
    // startPlayerTurn has been called (if battle isn't over).
    // Events have fired → dirty flags set → ticker refreshes.
  }

  // ── Lifecycle ───────────────────────────────────────────

  /**
   * Release all global listeners and destroy the Pixi subtree.
   * Must be called before discarding this scene to prevent
   * memory leaks and duplicate event handling.
   */
  destroy(): void {
    this.animations.destroy();
    this.floatingNumbers.destroy();
    this.screenShake.reset();
    // Unregister keyboard listener
    if (this.keydownHandler) {
      window.removeEventListener('keydown', this.keydownHandler);
      this.keydownHandler = null;
    }

    // Unsubscribe from game log
    if (this.unsubscribeLog) {
      this.unsubscribeLog();
      this.unsubscribeLog = null;
    }

    // Destroy Pixi subtree (also removes children from memory)
    this.container.destroy({ children: true });
  }

  // ── Keyboard shortcuts ───────────────────────────────────

  private setupKeyboard(): void {
    this.keydownHandler = (e: KeyboardEvent) => {
      if (!this.ctx || !this.engine) return;

      // Escape to cancel targeting or close modals
      if (e.key === 'Escape') {
        if (this.animations.isBusy) {
          this.skipPresentation();
          return;
        }
        if (this.pendingCard) {
          this.cancelTargeting();
          return;
        }
        if (this.inventoryPanel.isOpen) {
          this.inventoryPanel.hide();
          return;
        }
        if (this.pileViewerModal.isOpen) {
          this.pileViewerModal.hide();
          return;
        }
        return;
      }

      // 'E' or 'e' to end turn
      if (e.key === 'e' || e.key === 'E') {
        // Only if not typing in an input
        if (e.target === document.body) {
          this.handleEndTurn();
        }
        return;
      }

      // 'I' or 'i' to toggle inventory
      if (e.key === 'i' || e.key === 'I') {
        if (e.target === document.body) {
          this.toggleInventory();
        }
        return;
      }

      // Number keys 1-9 to play cards
      if (this.ctx.battle_state.isPlayerTurn && !this.pendingCard) {
        const num = parseInt(e.key);
        if (num >= 1 && num <= 9) {
          const hand = this.ctx.player.hand;
          if (num <= hand.length) {
            const card = hand[num - 1]!;
            this.handleCardClick(card);
          }
        }
      }
    };

    window.addEventListener('keydown', this.keydownHandler);
  }
}
