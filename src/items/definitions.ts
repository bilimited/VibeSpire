/**
 * 物品系统 —— 核心枚举与接口定义
 *
 * 物品分为四大类：
 * - CONSUMABLE (道具)：可消耗的药品/卷轴等，放入物品栏
 * - WEAPON (武器)：放入武器栏，提供战斗属性
 * - EQUIPMENT (装备/防具)：放入装备栏，提供防御属性
 * - ACCESSORY (饰品)：放入饰品栏，提供辅助属性
 *
 * 物品默认不可堆叠 (maxStack = 1)。
 * 物品仅可在战斗中使用，消耗品效果复用 CardEffect 体系。
 */

import type { CardEffect } from '../card/effect';

// ═══════════════════════════════════════════════════════════
// 枚举
// ═══════════════════════════════════════════════════════════

/** 物品大类 */
export enum ItemCategory {
  WEAPON = 'weapon',
  EQUIPMENT = 'equipment',
  ACCESSORY = 'accessory',
  CONSUMABLE = 'consumable',
}

/** 装备槽位 */
export enum SlotType {
  WEAPON = 'weapon',
  EQUIPMENT = 'equipment',
  ACCESSORY_1 = 'accessory_1',
  ACCESSORY_2 = 'accessory_2',
}

// ═══════════════════════════════════════════════════════════
// 物品定义（静态模板）
// ═══════════════════════════════════════════════════════════

export interface ItemDefinitionParams {
  itemId: string;
  name: string;
  description?: string;
  category: ItemCategory;
  /** 是否可堆叠（默认 false） */
  isStackable?: boolean;
  /** 最大堆叠数（默认 1，仅 isStackable=true 时有效） */
  maxStack?: number;
  /** 占用的槽位类型（仅装备类有效） */
  slotType?: SlotType;
  /** 消耗品的效果列表（仅 CONSUMABLE 有效，复用 CardEffect 体系） */
  effects?: readonly CardEffect[];
  /** 绑定的卡牌 ID（仅装备类有效，战斗开始时洗入抽牌堆） */
  boundCardIds?: string[];
  /** 装备 Power 工厂函数（仅 WEAPON/EQUIPMENT/ACCESSORY 有效） */
  powerFactory?: (item: import('./instance').EquippableItemInstance) => import('../power/base').Power;
}

export class ItemDefinition {
  readonly itemId: string;
  readonly name: string;
  readonly description: string;
  readonly category: ItemCategory;
  readonly isStackable: boolean;
  readonly maxStack: number;
  readonly slotType: SlotType | null;
  readonly boundCardIds: readonly string[];
  readonly effects: readonly CardEffect[];
  readonly powerFactory:
    | ((item: import('./instance').EquippableItemInstance) => import('../power/base').Power)
    | null;

  constructor(params: ItemDefinitionParams) {
    this.itemId = params.itemId;
    this.name = params.name;
    this.description = params.description ?? '';
    this.category = params.category;
    this.isStackable = params.isStackable ?? false;
    this.maxStack = params.maxStack ?? 1;

    if (params.category !== ItemCategory.CONSUMABLE) {
      this.slotType = params.slotType ?? null;
    } else {
      this.slotType = null;
    }

    this.boundCardIds = params.boundCardIds ?? [];
    this.effects = params.effects ?? [];
    this.powerFactory = params.powerFactory ?? null;
  }

  /** 是否为可装备类型（武器/装备/饰品） */
  get isEquippable(): boolean {
    return (
      this.category === ItemCategory.WEAPON ||
      this.category === ItemCategory.EQUIPMENT ||
      this.category === ItemCategory.ACCESSORY
    );
  }

  /** 是否为消耗品 */
  get isConsumable(): boolean {
    return this.category === ItemCategory.CONSUMABLE;
  }
}
