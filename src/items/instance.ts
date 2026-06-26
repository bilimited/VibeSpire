/**
 * 物品运行时实例
 *
 * ItemInstance 是物品的运行时表示，包含当前耐久度、堆叠数和槽位信息。
 * 遵循 CardInstance 的设计模式：持有定义引用，叠加运行时可变状态。
 */

import type { ItemDefinition } from './definitions';
import { ItemCategory, SlotType } from './definitions';
import type { Power } from '../power/base';

// ═══════════════════════════════════════════════════════════
// UID 生成
// ═══════════════════════════════════════════════════════════

let _uidCounter = 0;
export function generateUid(): string {
  _uidCounter += 1;
  return `item_${_uidCounter}_${Date.now().toString(36)}`;
}

/** 重置 UID 计数器（仅用于测试或 run 重启） */
export function resetUidCounter(): void {
  _uidCounter = 0;
}

// ═══════════════════════════════════════════════════════════
// 物品实例基类
// ═══════════════════════════════════════════════════════════

export class ItemInstance {
  readonly uid: string;
  readonly definition: ItemDefinition;
  durability: number;
  stackCount: number;

  constructor(definition: ItemDefinition, uid?: string) {
    this.uid = uid ?? generateUid();
    this.definition = definition;
    this.durability = definition.maxDurability;
    this.stackCount = 1;
  }

  /** 当前耐久度百分比 [0, 1] */
  get durabilityPercent(): number {
    if (this.definition.maxDurability <= 0) return 0;
    return Math.max(0, this.durability / this.definition.maxDurability);
  }

  /** 物品是否已损坏（耐久度归零） */
  get isBroken(): boolean {
    return this.definition.maxDurability > 0 && this.durability <= 0;
  }

  /** 是否为可装备物品 */
  get isEquippable(): boolean {
    return this.definition.isEquippable;
  }

  /** 是否为消耗品 */
  get isConsumable(): boolean {
    return this.definition.isConsumable;
  }

  /** 减少堆叠数，返回是否还有剩余 */
  reduceStack(count: number = 1): boolean {
    this.stackCount = Math.max(0, this.stackCount - count);
    return this.stackCount > 0;
  }

  /** 增加堆叠数（不超过 maxStack） */
  addStack(count: number = 1): void {
    this.stackCount = Math.min(this.definition.maxStack, this.stackCount + count);
  }
}

// ═══════════════════════════════════════════════════════════
// 可装备物品实例
// ═══════════════════════════════════════════════════════════

export class EquippableItemInstance extends ItemInstance {
  declare readonly definition: ItemDefinition;
  isEquipped: boolean = false;
  equippedSlot: SlotType | null = null;

  constructor(definition: ItemDefinition, uid?: string) {
    super(definition, uid);
  }

  /**
   * 创建此装备对应的 Power 实例。
   * 每次调用都应返回新的 Power 实例（不同实例可有不同 powerId）。
   */
  createPower(): Power | null {
    if (!this.definition.powerFactory) return null;
    return this.definition.powerFactory(this);
  }

  /** 减少耐久度，返回是否损坏（耐久归零） */
  reduceDurability(amount: number = 1): boolean {
    this.durability = Math.max(0, this.durability - amount);
    return this.isBroken;
  }

  /** 修复耐久度 */
  repairDurability(amount: number): void {
    this.durability = Math.min(
      this.definition.maxDurability,
      this.durability + amount,
    );
  }

  /** 根据 slotType 获取推荐的装备槽位 */
  static slotTypeForCategory(category: ItemCategory): SlotType | null {
    switch (category) {
      case ItemCategory.WEAPON: return SlotType.WEAPON;
      case ItemCategory.EQUIPMENT: return SlotType.EQUIPMENT;
      case ItemCategory.ACCESSORY: return SlotType.ACCESSORY_1; // 默认第一个饰品槽
      default: return null;
    }
  }
}
