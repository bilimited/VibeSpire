import type { CardDefinition } from '../card/definition';
import type { CardRegistry } from '../data/cards/registry';
import type { GameContext } from '../core/context';
import type { ItemInstance } from '../items/instance';
import type { InventorySlots } from '../items/inventory_slots';

// ═══════════════════════════════════════════════════════════════
// SerializedItem — 物品的跨战斗序列化形式
// ═══════════════════════════════════════════════════════════════

/** 序列化的物品条目（仅存储必要字段，通过 ItemRegistry 还原完整定义） */
export interface SerializedItem {
  itemId: string;
  uid: string;
  stackCount: number;
}

/** 序列化的物品栏状态 */
export interface SerializedInventory {
  weapon: SerializedItem | null;
  equipment: SerializedItem | null;
  accessories: [SerializedItem | null, SerializedItem | null];
  items: [SerializedItem | null, SerializedItem | null, SerializedItem | null, SerializedItem | null];
}

/** 创建空的序列化物品栏 */
export function createEmptySerializedInventory(): SerializedInventory {
  return {
    weapon: null,
    equipment: null,
    accessories: [null, null],
    items: [null, null, null, null],
  };
}

/** 深拷贝序列化物品栏 */
export function cloneSerializedInventory(inv: SerializedInventory): SerializedInventory {
  return {
    weapon: inv.weapon ? { ...inv.weapon } : null,
    equipment: inv.equipment ? { ...inv.equipment } : null,
    accessories: [
      inv.accessories[0] ? { ...inv.accessories[0] } : null,
      inv.accessories[1] ? { ...inv.accessories[1] } : null,
    ],
    items: [
      inv.items[0] ? { ...inv.items[0] } : null,
      inv.items[1] ? { ...inv.items[1] } : null,
      inv.items[2] ? { ...inv.items[2] } : null,
      inv.items[3] ? { ...inv.items[3] } : null,
    ],
  };
}

// ═══════════════════════════════════════════════════════════════
// UnitState — shared out-of-battle state for any unit
// ═══════════════════════════════════════════════════════════════

/**
 * 任何单位（玩家或随从）的局外持久状态。
 *
 * 在战斗之间保留，通过 RunState 在 GameDirector 层管理。
 * 未来可扩展：持久 Buff、临时修饰符等。
 */
export interface UnitState {
  currentHp: number;
  maxHp: number;
}

// ═══════════════════════════════════════════════════════════════
// 玩家角色
// ═══════════════════════════════════════════════════════════════

export enum PlayerCharacter {
  IRONCLAD = 'ironclad',
}

// ═══════════════════════════════════════════════════════════════
// RunState
// ═══════════════════════════════════════════════════════════════

/**
 * 跨战斗的全局运行状态。
 *
 * 保存所有在一次"爬塔"过程中需要跨战斗保留的数据：
 * - 牌组（cardId 列表，带升级标记）
 * - 金币
 * - 玩家局外状态（HP 等）
 * - 随从局外状态（companionId → HP）
 * - 角色
 */
export class RunState {
  readonly character: PlayerCharacter;
  deck: DeckEntry[];
  gold: number;

  /** 玩家局外状态 */
  playerState: UnitState;

  /** 随从局外状态，keyed by companionId */
  companionStates: Map<string, UnitState>;

  /** 物品栏持久状态 */
  inventory: SerializedInventory;

  constructor(params: {
    character: PlayerCharacter;
    deck: DeckEntry[];
    gold?: number;
    playerState: UnitState;
    inventory?: SerializedInventory;
  }) {
    this.character = params.character;
    this.deck = [...params.deck];
    this.gold = params.gold ?? 99;
    this.playerState = { ...params.playerState };
    this.companionStates = new Map();
    this.inventory = params.inventory ?? createEmptySerializedInventory();
  }

  // ── Backward-compat HP accessors (delegate to playerState) ──

  get currentHp(): number {
    return this.playerState.currentHp;
  }

  set currentHp(value: number) {
    this.playerState.currentHp = value;
  }

  get maxHp(): number {
    return this.playerState.maxHp;
  }

  set maxHp(value: number) {
    this.playerState.maxHp = value;
  }

  // ── 便捷方法 ──

  /** 根据 CardRegistry 展开 DeckEntry 为 CardDefinition 列表 */
  getDeckDefinitions(registry: CardRegistry): CardDefinition[] {
    return this.deck.map((entry) => {
      const def = registry.get(entry.cardId);
      if (!def) {
        throw new Error(
          `Card '${entry.cardId}' not found in registry. ` +
          `Make sure all relevant cards are registered before calling getDeckDefinitions().`,
        );
      }
      return def;
    });
  }

  /** 牌组中的卡片数量 */
  get deckSize(): number {
    return this.deck.length;
  }

  /** 是否仍然存活 */
  get isAlive(): boolean {
    return this.playerState.currentHp > 0;
  }

  /** 恢复全部生命 */
  healToFull(): void {
    this.playerState.currentHp = this.playerState.maxHp;
  }

  /** 治疗指定点数 */
  heal(amount: number): void {
    this.playerState.currentHp = Math.min(
      this.playerState.currentHp + amount,
      this.playerState.maxHp,
    );
  }

  /** 扣除生命 */
  takeDamage(amount: number): void {
    this.playerState.currentHp = Math.max(this.playerState.currentHp - amount, 0);
  }

  /** 增加最大生命 */
  increaseMaxHp(amount: number): void {
    this.playerState.maxHp += amount;
    this.playerState.currentHp += amount;
  }

  /** 减少最大生命 */
  decreaseMaxHp(amount: number): void {
    this.playerState.maxHp = Math.max(this.playerState.maxHp - amount, 1);
    if (this.playerState.currentHp > this.playerState.maxHp) {
      this.playerState.currentHp = this.playerState.maxHp;
    }
  }

  /** 添加/减少金币 */
  modifyGold(delta: number): void {
    this.gold = Math.max(this.gold + delta, 0);
  }

  /** 添加一张卡到牌组 */
  addCard(cardId: string, upgraded: boolean = false): void {
    this.deck.push({ cardId, upgraded });
  }

  /** 从牌组移除一张卡 */
  removeCard(cardId: string, upgraded: boolean = false): boolean {
    const idx = this.deck.findIndex(
      (e) => e.cardId === cardId && e.upgraded === upgraded,
    );
    if (idx === -1) return false;
    this.deck.splice(idx, 1);
    return true;
  }

  /** 升级牌组中某张未升级的卡 */
  upgradeCard(cardId: string): boolean {
    const entry = this.deck.find((e) => e.cardId === cardId && !e.upgraded);
    if (!entry) return false;
    entry.upgraded = true;
    return true;
  }

  /** 浅拷贝 */
  clone(): RunState {
    const cloned = new RunState({
      character: this.character,
      deck: [...this.deck],
      gold: this.gold,
      playerState: { ...this.playerState },
      inventory: cloneSerializedInventory(this.inventory),
    });
    for (const [id, state] of this.companionStates) {
      cloned.companionStates.set(id, { ...state });
    }
    return cloned;
  }

  /**
   * Sync state from the persistent GameContext into RunState.
   * Called after each battle and encounter to keep RunState in sync
   * for map UI display and future save/load.
   */
  syncFromContext(ctx: GameContext): void {
    // Player HP
    this.playerState = {
      currentHp: ctx.player.hp,
      maxHp: ctx.player.maxHp,
    };

    // Companion HP
    for (const comp of ctx.companions) {
      this.companionStates.set(comp.id, {
        currentHp: comp.hp,
        maxHp: comp.maxHp,
      });
    }

    // Inventory (serialize from Player's runtime inventory)
    this.inventory = serializeInventoryFromPlayer(ctx.player.inventory);
  }

  // ── 物品栏操作（地图层面，仅用于遭遇奖励等） ──

  /** 在地图上添加物品到物品栏（找空闲槽位） */
  addItemToMap(serialized: SerializedItem): boolean {
    const idx = this.inventory.items.findIndex((s) => s === null);
    if (idx === -1) return false;
    this.inventory.items[idx] = serialized;
    return true;
  }

  /** 在地图上移除物品 */
  removeItemFromMap(uid: string): boolean {
    // 搜索物品栏
    for (let i = 0; i < this.inventory.items.length; i++) {
      if (this.inventory.items[i]?.uid === uid) {
        this.inventory.items[i] = null;
        return true;
      }
    }
    // 搜索装备栏
    if (this.inventory.weapon?.uid === uid) {
      this.inventory.weapon = null;
      return true;
    }
    if (this.inventory.equipment?.uid === uid) {
      this.inventory.equipment = null;
      return true;
    }
    for (let i = 0; i < this.inventory.accessories.length; i++) {
      if (this.inventory.accessories[i]?.uid === uid) {
        this.inventory.accessories[i] = null;
        return true;
      }
    }
    return false;
  }

  /** 检查物品栏是否已满 */
  isMapInventoryFull(): boolean {
    return this.inventory.items.every((s) => s !== null);
  }
}

// ═══════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════

function itemToSerialized(item: ItemInstance | null): SerializedItem | null {
  if (!item) return null;
  return {
    itemId: item.definition.itemId,
    uid: item.uid,
    stackCount: item.stackCount,
  };
}

/** Serialize a Player's runtime InventorySlots to SerializedInventory. */
function serializeInventoryFromPlayer(inv: InventorySlots): SerializedInventory {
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

// ═══════════════════════════════════════════════════════════════
// DeckEntry
// ═══════════════════════════════════════════════════════════════

/** 牌组中单张卡的条目--仅存储 cardId + 升级标记 */
export interface DeckEntry {
  cardId: string;
  upgraded: boolean;
}
