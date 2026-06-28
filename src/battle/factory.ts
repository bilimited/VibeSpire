import { Player } from '../character/player';
import { BattleState } from './state';
import { ActionQueue } from '../core/action_queue';
import { EventBus } from '../core/event_bus';
import { Random } from '../core/random';
import { createGameLogger } from '../core/logger';
import { AddCardAction, ApplyPowerAction } from '../actions';
import { CardZone } from '../card/enums';
import { CardInstance } from '../card/instance';
import { PowerRemoveReason } from '../power/base';
import type { CardDefinition } from '../card/definition';
import type { EnemyRegistry } from '../data/enemies/registry';
import type { CompanionRegistry } from '../data/companions/registry';
import type { CardRegistry } from '../data/cards/registry';
import type { GameContext } from '../core/context';
import type { UnitState, SerializedInventory } from '../run/state';
import { ItemInstance, EquippableItemInstance } from '../items/instance';
import type { ItemRegistry } from '../items/registry';
import { setSlotItem, getEquippedItems } from '../items/inventory_slots';

/**
 * Configuration for creating a new run's persistent GameContext.
 * Used once at the start of a run.
 */
export interface RunInitConfig {
  playerName: string;
  playerHp: number;
  playerMaxHp: number;
  deck: readonly CardDefinition[];
  companionIds?: readonly string[];
  companionInitialStates?: ReadonlyMap<string, UnitState>;
  inventory?: SerializedInventory;
  seed?: number;
}

/**
 * Configuration for spawning enemies into an existing GameContext.
 * Used each time the player enters a battle node.
 */
export interface BattleEncounterConfig {
  enemyIds: readonly string[];
  seed?: number;
}

/**
 * BattleFactory — creates and manages the lifecycle of GameContext.
 *
 * Two-phase lifecycle:
 * 1. createRunContext() — called once at run start to create Player,
 *    Companions, and the persistent GameContext.
 * 2. prepareBattle() / cleanupBattle() — called per battle to spawn
 *    and remove enemies while keeping Player/Companion state intact.
 */
export class BattleFactory {
  private enemyRegistry: EnemyRegistry;
  private companionRegistry: CompanionRegistry;
  private itemRegistry: ItemRegistry | null = null;
  private cardRegistry: CardRegistry | null = null;

  constructor(
    enemyRegistry: EnemyRegistry,
    companionRegistry: CompanionRegistry,
    itemRegistry?: ItemRegistry,
    cardRegistry?: CardRegistry,
  ) {
    this.enemyRegistry = enemyRegistry;
    this.companionRegistry = companionRegistry;
    this.itemRegistry = itemRegistry ?? null;
    this.cardRegistry = cardRegistry ?? null;
  }

  // ── Run-level: create persistent GameContext ─────────────

  /** Create the persistent GameContext for a new run. Call once. */
  createRunContext(config: RunInitConfig): GameContext {
    const { playerName, playerHp, playerMaxHp, deck, companionIds, companionInitialStates, seed } = config;

    // ── Player ──
    const player = new Player(playerName, playerHp, playerMaxHp, 'player');

    // ── Companions ──
    const companions = (companionIds ?? []).map(id => {
      const companion = this.companionRegistry.create(id);
      if (!companion) throw new Error(`Companion '${id}' not found in registry`);
      return companion;
    });

    // Apply persisted companion HP overrides (cross-battle state)
    if (companionInitialStates) {
      for (const comp of companions) {
        const state = companionInitialStates.get(comp.id);
        if (state) {
          comp.hp = state.currentHp;
          comp.maxHp = state.maxHp;
        }
      }
    }

    // ── Assemble GameContext ──
    const battleState = new BattleState();
    const ctx: GameContext = {
      player,
      companions,
      enemies: [],
      action_queue: new ActionQueue(),
      event_bus: new EventBus(),
      random: new Random(seed ?? 42),
      battle_state: battleState,
      log: createGameLogger(() => battleState.turnNumber),
    };

    // ── Deserialize inventory → equip items, apply powers ──
    if (config.inventory && this.itemRegistry) {
      this.deserializeInventory(player, config.inventory, ctx);
    }

    // ── Deck: instantiate cards into draw pile ──
    for (const def of deck) {
      const card = new CardInstance(def);
      new AddCardAction(card, player, CardZone.DRAW_PILE).execute(ctx);
    }

    return ctx;
  }

  // ── Battle-level: spawn enemies ─────────────────────────

  /** Spawn enemies into the persistent GameContext for a new battle. */
  prepareBattle(ctx: GameContext, config: BattleEncounterConfig): void {
    const { enemyIds, seed } = config;

    // ── Create enemies ──
    const enemies = enemyIds.map(id => {
      const enemy = this.enemyRegistry.create(id);
      if (!enemy) throw new Error(`Enemy '${id}' not found in registry`);
      return enemy;
    });
    ctx.enemies = enemies;

    // ── Reset battle state ──
    ctx.battle_state.reset();

    // ── Update random seed if provided ──
    if (seed !== undefined) {
      ctx.random = new Random(seed);
    }

    // ── Prepare player (collect cards, reset block/energy) ──
    ctx.player.prepareForBattle();

    // ── Prepare companions ──
    for (const comp of ctx.companions) {
      comp.prepareForBattle();
    }

    // ── Equipment-bound cards (battle-scoped) ──
    // Equipment grants fresh copies of bound cards at the start of
    // each battle. These are marked battleScoped and removed in
    // cleanupBattle() — they do not persist to future battles.
    if (this.cardRegistry) {
      const equipped = getEquippedItems(ctx.player.inventory);
      for (const item of equipped) {
        for (const cardId of item.definition.boundCardIds) {
          const cardDef = this.cardRegistry.get(cardId);
          if (cardDef) {
            const card = new CardInstance(cardDef);
            card.battleScoped = true;
            new AddCardAction(card, ctx.player, CardZone.DRAW_PILE).execute(ctx);
          }
        }
      }
    }
  }

  // ── Battle-level: cleanup enemies ───────────────────────

  /** Remove all enemies and clean up after a battle ends. */
  cleanupBattle(ctx: GameContext): void {
    // ── Remove enemy Powers (unsubscribes from EventBus) ──
    for (const enemy of ctx.enemies) {
      for (const power of [...enemy.powers]) {
        enemy.removePower(power, ctx, PowerRemoveReason.DEATH);
      }
    }

    // ── Clear enemies ──
    ctx.enemies = [];

    // ── Clear ActionQueue ──
    ctx.action_queue.clear();

    // ── Remove battle-scoped Powers from Player and Companions ──
    // Card-granted buffs/debuffs (Barricade, Strength, Thorns, etc.)
    // should not persist across battles. Equipment/relic powers stay.
    for (const power of [...ctx.player.powers]) {
      if (power.battleScoped) {
        ctx.player.removePower(power, ctx, PowerRemoveReason.BATTLE_END);
      }
    }
    for (const comp of ctx.companions) {
      for (const power of [...comp.powers]) {
        if (power.battleScoped) {
          comp.removePower(power, ctx, PowerRemoveReason.BATTLE_END);
        }
      }
    }

    // ── Remove battle-scoped cards ──
    // Equipment-bound cards, status/curse cards, and other temporary
    // cards marked battleScoped are removed — they will be re-added
    // by the next prepareBattle() if the equipment is still equipped.
    ctx.player.removeBattleScopedCards();
    for (const comp of ctx.companions) {
      comp.removeBattleScopedCards();
    }

    // ── Clean up characters (reset block; keep persistent Powers) ──
    ctx.player.cleanupAfterBattle();
    for (const comp of ctx.companions) {
      comp.cleanupAfterBattle();
    }
  }

  // ── Private helpers ─────────────────────────────────────

  /** Deserialize inventory, equip items, and apply their Powers. */
  private deserializeInventory(
    player: Player,
    serialized: SerializedInventory,
    ctx: GameContext,
  ): void {
    if (!this.itemRegistry) return;

    // Weapon
    if (serialized.weapon) {
      const inst = this.itemRegistry.createInstance(serialized.weapon.itemId, serialized.weapon.uid);
      if (inst instanceof EquippableItemInstance) {
        inst.stackCount = serialized.weapon.stackCount;
        setSlotItem(player.inventory, inst.definition.slotType!, inst);
        const power = inst.createPower();
        if (power) {
          new ApplyPowerAction(player, power).execute(ctx);
        }
      }
    }

    // Equipment
    if (serialized.equipment) {
      const inst = this.itemRegistry.createInstance(serialized.equipment.itemId, serialized.equipment.uid);
      if (inst instanceof EquippableItemInstance) {
        inst.stackCount = serialized.equipment.stackCount;
        setSlotItem(player.inventory, inst.definition.slotType!, inst);
        const power = inst.createPower();
        if (power) {
          new ApplyPowerAction(player, power).execute(ctx);
        }
      }
    }

    // Accessories
    for (let i = 0; i < 2; i++) {
      const ser = serialized.accessories[i];
      if (ser) {
        const inst = this.itemRegistry.createInstance(ser.itemId, ser.uid);
        if (inst instanceof EquippableItemInstance) {
          inst.stackCount = ser.stackCount;
          setSlotItem(player.inventory, inst.definition.slotType!, inst);
          const power = inst.createPower();
          if (power) {
            new ApplyPowerAction(player, power).execute(ctx);
          }
        }
      }
    }

    // Bag items
    for (let i = 0; i < 4; i++) {
      const ser = serialized.items[i];
      if (ser) {
        const inst = this.itemRegistry.createInstance(ser.itemId, ser.uid);
        if (inst) {
          inst.stackCount = ser.stackCount;
          player.inventory.items[i] = inst;
        }
      }
    }
  }
}
