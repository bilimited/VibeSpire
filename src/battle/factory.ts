import { Player } from '../character/player';
import { BattleState } from './state';
import { BattleEngine } from './engine';
import { ActionQueue } from '../core/action_queue';
import { EventBus } from '../core/event_bus';
import { Random } from '../core/random';
import { createGameLogger } from '../core/logger';
import { AddCardAction, ApplyPowerAction } from '../actions';
import { CardZone } from '../card/enums';
import { CardInstance } from '../card/instance';
import type { CardDefinition } from '../card/definition';
import type { EnemyRegistry } from '../data/enemies/registry';
import type { CompanionRegistry } from '../data/companions/registry';
import type { CardRegistry } from '../data/cards/registry';
import type { GameContext } from '../core/context';
import type { UnitState, SerializedInventory } from '../run/state';
import { ItemInstance, EquippableItemInstance } from '../items/instance';
import type { ItemRegistry } from '../items/registry';
import { createEmptyInventory, setSlotItem, findFreeItemSlot, getEquippedItems } from '../items/inventory_slots';

/**
 * 单场战斗的配置——纯数据，不含注册中心依赖。
 */
export interface BattleConfig {
  /** 玩家名称 */
  playerName: string;
  /** 玩家当前生命值 */
  playerHp: number;
  /** 玩家最大生命值 */
  playerMaxHp: number;
  /** 卡组（CardDefinition 列表，每张即为牌组中一张卡） */
  deck: readonly CardDefinition[];
  /** 敌人 ID 列表（从 EnemyRegistry 查找） */
  enemyIds: readonly string[];
  /** 随从 ID 列表（从 CompanionRegistry 查找，可选） */
  companionIds?: readonly string[];
  /** 随从初始 HP 覆盖（companionId → UnitState），用于跨战斗持久化 */
  companionInitialStates?: ReadonlyMap<string, UnitState>;
  /** 随机种子，默认 42 */
  seed?: number;
  /** 物品栏持久状态（从 RunState 传入） */
  inventory?: SerializedInventory;
}

/**
 * 战斗初始化结果。
 */
export interface BattleInitResult {
  ctx: GameContext;
  engine: BattleEngine;
}

/**
 * 战斗工厂——根据 BattleConfig 创建一场战斗。
 *
 * 将玩家 / 敌人 / 随从的组装逻辑完全独立于具体数据，使得
 * buildBattle() 只需提供一个配置对象即可。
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

  /** 根据配置创建一场新的战斗 */
  create(config: BattleConfig): BattleInitResult {
    const { playerName, playerHp, playerMaxHp, deck, enemyIds, companionIds, companionInitialStates, seed } = config;

    // ── 玩家 ──
    const player = new Player(playerName, playerHp, playerMaxHp, 'player');
    player.hand = [];
    player.discardPile = [];

    // ── 敌人 ──
    const enemies = enemyIds.map(id => {
      const enemy = this.enemyRegistry.create(id);
      if (!enemy) throw new Error(`Enemy '${id}' not found in registry`);
      return enemy;
    });

    // ── 随从 ──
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

    // ── 组装 ──
    const battleState = new BattleState();
    const ctx: GameContext = {
      player,
      companions,
      enemies,
      action_queue: new ActionQueue(),
      event_bus: new EventBus(),
      random: new Random(seed ?? 42),
      battle_state: battleState,
      log: createGameLogger(() => battleState.turnNumber),
    };

    // ── 物品栏反序列化 ──
    if (config.inventory && this.itemRegistry) {
      this.deserializeInventory(player, config.inventory, ctx);
    }

    // ── 牌组洗入抽牌堆 ──
    for (const def of deck) {
      const card = new CardInstance(def);
      new AddCardAction(card, player, CardZone.DRAW_PILE).execute(ctx);
    }

    // ── 装备绑定卡牌（战斗开始时洗入抽牌堆） ──
    if (this.cardRegistry) {
      const equipped = getEquippedItems(player.inventory);
      for (const item of equipped) {
        for (const cardId of item.definition.boundCardIds) {
          const cardDef = this.cardRegistry.get(cardId);
          if (cardDef) {
            const card = new CardInstance(cardDef);
            new AddCardAction(card, player, CardZone.DRAW_PILE).execute(ctx);
          }
        }
      }
    }

    const engine = new BattleEngine(ctx);
    return { ctx, engine };
  }

  /** 从序列化数据还原物品栏，并为已装备物品施加 Power */
  private deserializeInventory(
    player: Player,
    serialized: SerializedInventory,
    ctx: GameContext,
  ): void {
    if (!this.itemRegistry) return;

    // 还原武器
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

    // 还原装备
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

    // 还原饰品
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

    // 还原物品栏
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
