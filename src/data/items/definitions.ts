/**
 * 示例物品定义
 *
 * 包含消耗品、武器、装备、饰品四大类物品的模板定义。
 * 装备效果通过 EquipmentPower 子类实现，复用 Power 钩子系统。
 */

import { ItemDefinition, ItemCategory, SlotType } from '../../items/definitions';
import { HealEffect, GainBlockEffect, GainEnergyEffect, DrawCardsEffect, ApplyPowerEffect } from '../../card/effect';
import type { CardEffect } from '../../card/effect';
import { StrengthPower } from '../powers/definitions';
import { EquipmentPower } from '../../items/equipment_power';
import type { EquippableItemInstance } from '../../items/instance';
import type { GameContext } from '../../core/context';
import type { AnyGameEvent } from '../../events';
import { LoseHpAction } from '../../actions';

// ═══════════════════════════════════════════════════════════
// 装备 Power 子类
// ═══════════════════════════════════════════════════════════

/** 铁剑 Power：增加造成的伤害 */
export class IronSwordPower extends EquipmentPower {
  declare powerId: string;
  declare name: string;

  modifyDamageDealt(_ctx: GameContext, damage: number): number {
    return damage + this.amount; // amount = 3 by default
  }
}

/** 皮甲 Power：减少受到的伤害 */
export class LeatherArmorPower extends EquipmentPower {
  declare powerId: string;
  declare name: string;

  modifyDamageTaken(_ctx: GameContext, damage: number): number {
    return Math.max(0, damage - this.amount); // amount = 2 by default
  }
}

/** 幸运护符 Power：增加抽牌数 */
export class LuckyCharmPower extends EquipmentPower {
  declare powerId: string;
  declare name: string;

  modifyDrawCount(_ctx: GameContext, count: number): number {
    return count + this.amount; // amount = 1
  }
}

/** 荆棘戒指 Power：被攻击时反弹伤害 */
export class ThornRingPower extends EquipmentPower {
  declare powerId: string;
  declare name: string;

  onEvent(ctx: GameContext, event: AnyGameEvent): void { 
    if (event.type === 'attacked' && event.target === this.owner) {
      ctx.action_queue.push(
        new LoseHpAction(event.source, this.amount), // amount = 2
      );
    }
  }
}

/** 重甲 Power：增加格挡获取 */
export class HeavyArmorPower extends EquipmentPower {
  declare powerId: string;
  declare name: string;

  modifyBlockGained(_ctx: GameContext, block: number): number {
    return block + this.amount; // amount = 3
  }
}

// ═══════════════════════════════════════════════════════════
// 消耗品效果定义（复用 CardEffect 体系）
// ═══════════════════════════════════════════════════════════

const HEAL_20: CardEffect[] = [new HealEffect(20)];
const STRENGTH_EFFECTS: CardEffect[] = [new ApplyPowerEffect(() => new StrengthPower(2))];
const BLOCK_EFFECT: CardEffect[] = [new GainBlockEffect(12)];
const ENERGY_EFFECT: CardEffect[] = [new GainEnergyEffect(2)];
const DRAW_EFFECT: CardEffect[] = [new DrawCardsEffect(3)];

// ═══════════════════════════════════════════════════════════
// 物品定义
// ═══════════════════════════════════════════════════════════

/** 生命药水 —— 在战斗中恢复 20 点生命 */
export const HEALTH_POTION = new ItemDefinition({
  itemId: 'health_potion',
  name: '生命药水',
  description: '在战斗中恢复 20 点生命值。',
  category: ItemCategory.CONSUMABLE,
  effects: HEAL_20,
});

/** 力量药水 —— 获得 2 点力量 */
export const STRENGTH_POTION = new ItemDefinition({
  itemId: 'strength_potion',
  name: '力量药水',
  description: '在战斗中获得 2 点力量。',
  category: ItemCategory.CONSUMABLE,
  effects: STRENGTH_EFFECTS,
});

/** 格挡药水 —— 获得 12 点格挡 */
export const BLOCK_POTION = new ItemDefinition({
  itemId: 'block_potion',
  name: '格挡药水',
  description: '在战斗中获得 12 点格挡。',
  category: ItemCategory.CONSUMABLE,
  effects: BLOCK_EFFECT,
});

/** 能量药水 —— 获得 2 点能量 */
export const ENERGY_POTION = new ItemDefinition({
  itemId: 'energy_potion',
  name: '能量药水',
  description: '在战斗中获得 2 点能量。',
  category: ItemCategory.CONSUMABLE,
  effects: ENERGY_EFFECT,
});

/** 迅捷药水 —— 抽 3 张牌 */
export const SWIFT_POTION = new ItemDefinition({
  itemId: 'swift_potion',
  name: '迅捷药水',
  description: '在战斗中抽 3 张牌。',
  category: ItemCategory.CONSUMABLE,
  effects: DRAW_EFFECT,
});

// ── 装备 ──

/** 铁剑 —— 武器，造成伤害 +3，绑定 strike / whirlwind 两张攻击牌 */
export const IRON_SWORD = new ItemDefinition({
  itemId: 'iron_sword',
  name: '铁剑',
  description: '造成伤害 +3，战斗开始时获得 strike 和 whirlwind 卡牌。',
  category: ItemCategory.WEAPON,
  slotType: SlotType.WEAPON,
  boundCardIds: ['strike', 'whirlwind'],
  powerFactory: (item: EquippableItemInstance) => new IronSwordPower(item, 3),
});

/** 皮甲 —— 装备，受到伤害 -2 */
export const LEATHER_ARMOR = new ItemDefinition({
  itemId: 'leather_armor',
  name: '皮甲',
  description: '受到伤害 -2。',
  category: ItemCategory.EQUIPMENT,
  slotType: SlotType.EQUIPMENT,
  powerFactory: (item: EquippableItemInstance) => new LeatherArmorPower(item, 2),
});

/** 重甲 —— 装备，获得格挡 +3 */
export const HEAVY_ARMOR = new ItemDefinition({
  itemId: 'heavy_armor',
  name: '重甲',
  description: '获得格挡 +3。',
  category: ItemCategory.EQUIPMENT,
  slotType: SlotType.EQUIPMENT,
  powerFactory: (item: EquippableItemInstance) => new HeavyArmorPower(item, 3),
});

/** 幸运护符 —— 饰品，每回合多抽 1 张牌 */
export const LUCKY_CHARM = new ItemDefinition({
  itemId: 'lucky_charm',
  name: '幸运护符',
  description: '每回合多抽 1 张牌。',
  category: ItemCategory.ACCESSORY,
  slotType: SlotType.ACCESSORY_1,
  powerFactory: (item: EquippableItemInstance) => new LuckyCharmPower(item, 1),
});

/** 荆棘戒指 —— 饰品，被攻击时反弹 2 点伤害 */
export const THORN_RING = new ItemDefinition({
  itemId: 'thorn_ring',
  name: '荆棘戒指',
  description: '被攻击时反弹 2 点伤害。',
  category: ItemCategory.ACCESSORY,
  slotType: SlotType.ACCESSORY_1,
  powerFactory: (item: EquippableItemInstance) => new ThornRingPower(item, 2),
});

// ═══════════════════════════════════════════════════════════
// 全部物品列表（用于注册）
// ═══════════════════════════════════════════════════════════

export const ALL_ITEMS: ItemDefinition[] = [
  // 消耗品
  HEALTH_POTION,
  STRENGTH_POTION,
  BLOCK_POTION,
  ENERGY_POTION,
  SWIFT_POTION,
  // 装备
  IRON_SWORD,
  LEATHER_ARMOR,
  HEAVY_ARMOR,
  LUCKY_CHARM,
  THORN_RING,
];
