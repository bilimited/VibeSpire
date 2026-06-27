import { BattlePhase } from './state';
import { TargetType } from '../card/enums';
import {
  DrawCardsAction,
  PlayCardAction,
  DiscardCardAction,
  ExhaustCardAction,
  WaitForContinueAction,
} from '../actions';
import { UseItemAction } from '../items/actions';
import type { GameContext } from '../core/context';
import type { CardInstance } from '../card/instance';
import type { Character } from '../character/base';
import type { PlayerPrompt, ChoiceResult, PromptHandler } from '../core/prompt';
import type { TurnStartedEvent, TurnEndedEvent } from '../events';
import { LogCategory, LogImportance } from '../core/log_types';
import { text, name, num, system } from '../core/log_helpers';
import type { UnitState, SerializedInventory, SerializedItem } from '../run/state';

import type { Player } from '../character/player';
import type { ItemInstance, EquippableItemInstance } from '../items/instance';

// ═══════════════════════════════════════════════════════════════
// BattleResult — snapshot returned after a battle concludes
// ═══════════════════════════════════════════════════════════════

export interface BattleResult {
  outcome: 'victory' | 'defeat';
  player: UnitState;
  companions: Array<{ id: string } & UnitState>;
  /** 物品栏快照（用于同步回 RunState） */
  inventory: SerializedInventory;
}

// ═══════════════════════════════════════════════════════════════
// BattleEngine
// ═══════════════════════════════════════════════════════════════

export class BattleEngine {
  private ctx: GameContext;
  private promptHandler: PromptHandler | null = null;
  private logHandlers: Array<{ type: string; handler: (event: any) => void }> = [];

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.subscribeLogHandlers();
  }

  /** Subscribe turn start/end log handlers (called once, persist across battles). */
  private subscribeLogHandlers(): void {
    const onTurnStart = (e: TurnStartedEvent) => {
      this.ctx.log.entry(
        [system('—— 第 '), num(e.turnNumber), system(' 回合 · '), name(e.character.name), system('的回合开始 ——')],
        LogCategory.TURN,
        LogImportance.LOW,
      );
    };
    const onTurnEnd = (e: TurnEndedEvent) => {
      this.ctx.log.entry(
        [system('—— 第 '), num(e.turnNumber), system(' 回合 · '), name(e.character.name), system('的回合结束 ——')],
        LogCategory.TURN,
        LogImportance.LOW,
      );
    };
    this.ctx.event_bus.subscribe('turn_started', onTurnStart);
    this.ctx.event_bus.subscribe('turn_ended', onTurnEnd);
    this.logHandlers.push({ type: 'turn_started', handler: onTurnStart });
    this.logHandlers.push({ type: 'turn_ended', handler: onTurnEnd });
  }

  /** Inject the UI layer's prompt handler. */
  setPromptHandler(handler: PromptHandler): void {
    this.promptHandler = handler;
  }

  /** Start a new battle: clear log, shuffle deck, draw opening hand. */
  startBattle(): void {
    // Clear battle log from previous battle
    this.ctx.log.clear();

    this.ctx.battle_state.phase = BattlePhase.PLAYER_TURN;
    this.ctx.battle_state.turnNumber = 1;

    this.ctx.event_bus.publish({ type: 'battle_started' });
    this.ctx.event_bus.publish({
      type: 'turn_started',
      turnNumber: this.ctx.battle_state.turnNumber,
      character: this.ctx.player,
    });

    // Shuffle draw pile (cards were collected by Player.prepareForBattle())
    this.ctx.player.drawPile = this.ctx.random.shuffle(this.ctx.player.drawPile);

    // Innate: move innate cards to the top of the draw pile so they are
    // guaranteed in the opening hand (pop() draws from the end).
    const innate = this.ctx.player.drawPile.filter(c => c.definition.innate);
    const rest = this.ctx.player.drawPile.filter(c => !c.definition.innate);
    this.ctx.player.drawPile = [...rest, ...innate];

    this.ctx.action_queue.push(new DrawCardsAction(this.ctx.player, 5));
    this.ctx.action_queue.runAll(this.ctx);
  }

  /** End the current battle. Reset block/energy, keep Powers and cards. */
  endBattle(_outcome: 'victory' | 'defeat'): void {
    // Block and energy are reset in Character.cleanupAfterBattle() / Player.prepareForBattle()
    // which are called by BattleFactory.cleanupBattle() / prepareBattle().
    // This method is a hook for any engine-level cleanup needed between battles.
    // Currently the engine-level log subscriptions persist — no teardown needed.
  }

  /** Player plays a card. Handles pending choices (e.g. "discard 2 cards"). */
  async playCard(
    card: CardInstance,
    target: Character | Character[] | null = null,
  ): Promise<void> {
    // Rule hook: can play card?
    for (const p of this.ctx.player.powers) {
      if (!p.canPlayCard(this.ctx, card)) return;
    }

    if (!card.definition.playable) return;

    if (card.currentCost > this.ctx.player.energy) return;

    // Resolve target from card definition if not provided
    let actualTarget: Character | Character[] | null = target;
    if (actualTarget === null) {
      const tt = card.definition.targetType;
      const alive = this.ctx.enemies.filter(e => e.isAlive);
      switch (tt) {
        case TargetType.SELF:
          actualTarget = this.ctx.player;
          break;
        case TargetType.SINGLE_ENEMY:
          actualTarget = alive[0] ?? null;
          break;
        case TargetType.ALL_ENEMIES:
          actualTarget = alive;
          break;
        case TargetType.RANDOM_ENEMY:
          actualTarget = alive.length > 0 ? this.ctx.random.pick(alive) : null;
          break;
      }
    }

    if (actualTarget === null) return;

    this.ctx.action_queue.push(
      new PlayCardAction(card, this.ctx.player, actualTarget),
    );
    this.ctx.action_queue.runAll(this.ctx);

    // Process any pending player choices spawned by card effects
    await this.resolvePendingChoices();

    this.checkBattleEnd();
  }

  /** End the player's turn. Discard hand, switch to enemy turn. */
  async endPlayerTurn(): Promise<void> {
    this.ctx.event_bus.publish({
      type: 'turn_ended',
      turnNumber: this.ctx.battle_state.turnNumber,
      character: this.ctx.player,
    });

    this.ctx.player.onTurnEnd(this.ctx);

    // Reset cost modifiers on all cards in hand
    const handSnapshot = [...this.ctx.player.hand];
    for (const card of handSnapshot) {
      card.resetTurnModifiers();
    }

    // Phase A — Ethereal: exhaust cards with the ethereal keyword
    for (const card of [...this.ctx.player.hand]) {
      if (card.definition.ethereal) {
        this.ctx.action_queue.push(new ExhaustCardAction(card, this.ctx.player));
      }
    }

    // Phase B — Discard non-retain cards (retain cards stay in hand)
    for (const card of [...this.ctx.player.hand]) {
      if (!card.definition.retain && !card.definition.ethereal) {
        this.ctx.action_queue.push(
          new DiscardCardAction(card, this.ctx.player, 'turn_end'),
        );
      }
    }
    this.ctx.action_queue.runAll(this.ctx);

    this.ctx.battle_state.phase = BattlePhase.COMPANION_TURN;
    await this.executeCompanionTurn();
  }

  /** Check victory / defeat conditions. */
  checkBattleEnd(): void {
    if (this.ctx.battle_state.isBattleOver) return;

    if (!this.ctx.player.isAlive) {
      this.ctx.battle_state.phase = BattlePhase.DEFEAT;
      this.ctx.battle_state.isBattleOver = true;
      this.ctx.event_bus.publish({ type: 'battle_ended', result: 'defeat' });
    } else if (this.ctx.enemies.every(e => !e.isAlive)) {
      this.ctx.battle_state.phase = BattlePhase.VICTORY;
      this.ctx.battle_state.isBattleOver = true;
      this.ctx.event_bus.publish({ type: 'battle_ended', result: 'victory' });
    }
  }

  /**
   * Return a pure-data snapshot of the battle outcome.
   * Called by GameDirector after battle ends to sync state back to RunState.
   */
  getBattleResult(): BattleResult {
    return {
      outcome:
        this.ctx.battle_state.phase === BattlePhase.VICTORY ? 'victory' : 'defeat',
      player: {
        currentHp: this.ctx.player.hp,
        maxHp: this.ctx.player.maxHp,
      },
      companions: this.ctx.companions.map((c) => ({
        id: c.id,
        currentHp: c.hp,
        maxHp: c.maxHp,
      })),
      inventory: serializePlayerInventory(this.ctx.player),
    };
  }

  // ── Item operations ─────────────────────────────────────

  /**
   * Use a consumable item from inventory.
   * All items are battle-only; effects are executed via the CardEffect system.
   */
  useItem(itemUid: string): void {
    this.ctx.action_queue.push(
      new UseItemAction(this.ctx.player, itemUid),
    );
    this.ctx.action_queue.runAll(this.ctx);
  }

  // ── Private ───────────────────────────────────────────

  /** Loop through pending choices until the queue is clear. */
  private async resolvePendingChoices(): Promise<void> {
    while (this.ctx.action_queue.hasPendingChoice) {
      const prompt = this.ctx.action_queue.currentPendingPrompt;
      if (!prompt) break;
      const result = await this.resolvePrompt(prompt);
      this.ctx.action_queue.resolveChoice(result, this.ctx);
      this.ctx.action_queue.runAll(this.ctx);
    }
  }

  private async resolvePrompt(prompt: PlayerPrompt): Promise<ChoiceResult> {
    if (!this.promptHandler) {
      throw new Error(
        'No prompt handler registered — call setPromptHandler()',
      );
    }
    return await this.promptHandler(prompt);
  }

  /** Execute each alive companion's turn in order.
   *  Companions target random enemies and act automatically. */
  private async executeCompanionTurn(): Promise<void> {
    const aliveCompanions = this.ctx.companions.filter(c => c.isAlive);

    if (aliveCompanions.length === 0) {
      // No companions active — skip directly to enemy turn
      await this.executeEnemyTurn();
      return;
    }

    for (let i = 0; i < aliveCompanions.length; i++) {
      const comp = aliveCompanions[i]!;

      this.ctx.event_bus.publish({
        type: 'turn_started',
        turnNumber: this.ctx.battle_state.turnNumber,
        character: comp,
      });

      comp.takeTurn(this.ctx);
      this.ctx.action_queue.runAll(this.ctx);

      // Auto-cancel pending choices during companion turns
      if (this.ctx.action_queue.hasPendingChoice) {
        this.ctx.action_queue.cancelPending();
      }

      comp.onTurnEnd(this.ctx);

      this.ctx.event_bus.publish({
        type: 'turn_ended',
        turnNumber: this.ctx.battle_state.turnNumber,
        character: comp,
      });

      this.checkBattleEnd();
      if (this.ctx.battle_state.isBattleOver) return;
    }

    // One pause after all companions act so the player can read the log
    this.ctx.action_queue.push(
      new WaitForContinueAction(aliveCompanions[aliveCompanions.length - 1]!),
    );
    this.ctx.action_queue.runAll(this.ctx);
    await this.resolvePendingChoices();

    if (!this.ctx.battle_state.isBattleOver) {
      await this.executeEnemyTurn();
    }
  }

  /** Execute each alive enemy's turn in order. Pauses between enemies so the
   *  player can read the battle log before the next enemy acts. */
  private async executeEnemyTurn(): Promise<void> {
    const aliveEnemies = this.ctx.enemies.filter(e => e.isAlive);

    for (let i = 0; i < aliveEnemies.length; i++) {
      const enemy = aliveEnemies[i]!;

      this.ctx.event_bus.publish({
        type: 'turn_started',
        turnNumber: this.ctx.battle_state.turnNumber,
        character: enemy,
      });

      enemy.takeTurn(this.ctx);
      this.ctx.action_queue.runAll(this.ctx);

      // Auto-cancel pending choices during enemy turns
      if (this.ctx.action_queue.hasPendingChoice) {
        this.ctx.action_queue.cancelPending();
      }

      enemy.onTurnEnd(this.ctx);

      this.ctx.event_bus.publish({
        type: 'turn_ended',
        turnNumber: this.ctx.battle_state.turnNumber,
        character: enemy,
      });

      this.checkBattleEnd();
      if (this.ctx.battle_state.isBattleOver) return;

      // Pause after every enemy's turn so the player can read the battle log.
      this.ctx.action_queue.push(new WaitForContinueAction(enemy));
      this.ctx.action_queue.runAll(this.ctx);
      await this.resolvePendingChoices();
    }

    if (!this.ctx.battle_state.isBattleOver) {
      this.startPlayerTurn();
    }
  }

  /** Begin a new player turn. */
  private startPlayerTurn(): void {
    this.ctx.battle_state.phase = BattlePhase.PLAYER_TURN;
    this.ctx.battle_state.turnNumber += 1;

    this.ctx.event_bus.publish({
      type: 'turn_started',
      turnNumber: this.ctx.battle_state.turnNumber,
      character: this.ctx.player,
    });

    this.ctx.player.startTurn(this.ctx);
    this.ctx.action_queue.push(new DrawCardsAction(this.ctx.player, 5));
    this.ctx.action_queue.runAll(this.ctx);
  }
}

// ═══════════════════════════════════════════════════════════
// Helper: serialize player inventory for BattleResult
// ═══════════════════════════════════════════════════════════

function itemToSerialized(item: ItemInstance | null): SerializedItem | null {
  if (!item) return null;
  return {
    itemId: item.definition.itemId,
    uid: item.uid,
    stackCount: item.stackCount,
  };
}

function serializePlayerInventory(player: Player): SerializedInventory {
  const inv = player.inventory;
  return {
    weapon: itemToSerialized(inv.weapon),
    equipment: itemToSerialized(inv.equipment),
    accessories: [
      itemToSerialized(inv.accessories[0]),
      itemToSerialized(inv.accessories[1]),
    ],
    items: [
      itemToSerialized(inv.items[0]),
      itemToSerialized(inv.items[1]),
      itemToSerialized(inv.items[2]),
      itemToSerialized(inv.items[3]),
    ],
  };
}
