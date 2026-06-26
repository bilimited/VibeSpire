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
 */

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

/** 物品使用时机 */
export enum ItemUseTiming {
  /** 任何时候（地图 + 战斗）均可使用 */
  ANYTIME = 'anytime',
  /** 仅在战斗中使用（通过 UseItemAction） */
  BATTLE_ONLY = 'battle_only',
}

// ═══════════════════════════════════════════════════════════
// 消耗品效果定义
// ═══════════════════════════════════════════════════════════

/** 消耗品效果类型 —— 涵盖常见消耗品行为 */
export type ConsumableEffectType =
  | 'heal'            // 恢复生命
  | 'gain_block'      // 获得格挡
  | 'gain_energy'     // 获得能量
  | 'apply_power'     // 施加 Power (需提供 powerFactory)
  | 'deal_damage'     // 造成伤害
  | 'draw_cards'      // 抽牌
  ;

/** 消耗品效果的单个条目 */
export interface ConsumableEffectDef {
  readonly effectType: ConsumableEffectType;
  /** 效果的数值（治疗量、伤害量、格挡量、抽牌数等） */
  readonly amount?: number;
  /** 仅 apply_power 需要：Power 工厂函数 */
  readonly powerFactory?: () => import('../power/base').Power;
}

// ═══════════════════════════════════════════════════════════
// 物品定义（静态模板）
// ═══════════════════════════════════════════════════════════

export interface ItemDefinitionParams {
  itemId: string;
  name: string;
  description?: string;
  category: ItemCategory;
  /** 使用时机：战斗中使用还是随时可用 */
  useTiming?: ItemUseTiming;
  /** 最大耐久度（仅装备类有效） */
  maxDurability?: number;
  /** 是否可堆叠（默认 false） */
  isStackable?: boolean;
  /** 最大堆叠数（默认 1，仅 isStackable=true 时有效） */
  maxStack?: number;
  /** 占用的槽位类型（仅装备类有效） */
  slotType?: SlotType;
  /** 消耗品的效果列表（仅 CONSUMABLE 有效） */
  consumableEffects?: readonly ConsumableEffectDef[];
  /** 装备 Power 工厂函数（仅 WEAPON/EQUIPMENT/ACCESSORY 有效） */
  powerFactory?: (item: import('./instance').EquippableItemInstance) => import('../power/base').Power;
}

export class ItemDefinition {
  readonly itemId: string;
  readonly name: string;
  readonly description: string;
  readonly category: ItemCategory;
  readonly useTiming: ItemUseTiming;
  readonly maxDurability: number;
  readonly isStackable: boolean;
  readonly maxStack: number;
  readonly slotType: SlotType | null;
  readonly consumableEffects: readonly ConsumableEffectDef[];
  readonly powerFactory:
    | ((item: import('./instance').EquippableItemInstance) => import('../power/base').Power)
    | null;

  constructor(params: ItemDefinitionParams) {
    this.itemId = params.itemId;
    this.name = params.name;
    this.description = params.description ?? '';
    this.category = params.category;
    this.useTiming = params.useTiming ?? ItemUseTiming.ANYTIME;
    this.isStackable = params.isStackable ?? false;
    this.maxStack = params.maxStack ?? 1;

    if (params.category !== ItemCategory.CONSUMABLE) {
      this.maxDurability = params.maxDurability ?? 100;
      this.slotType = params.slotType ?? null;
    } else {
      this.maxDurability = 0;
      this.slotType = null;
    }

    this.consumableEffects = params.consumableEffects ?? [];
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
