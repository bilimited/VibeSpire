/**
 * 装备 Power 基类
 *
 * 装备效果通过 Power 系统实现。装备被装备时，会自动对角色施加一个
 * EquipmentPower 实例（PowerDuration.PERMANENT）；卸下时移除。
 *
 * 与普通 Power 的区别：
 * - 持有 sourceItem 引用，用于跟踪装备来源
 * - 提供 onBreak / onDurabilityChange 等装备专用钩子
 * - powerId 使用 equip_<uid> 格式确保多实例唯一性
 */

import { Power, PowerDuration } from '../power/base';
import type { GameContext } from '../core/context';
import type { EquippableItemInstance } from './instance';

export abstract class EquipmentPower extends Power {
  /** 来源装备 */
  readonly sourceItem: EquippableItemInstance;

  // 在构造函数中赋值（覆盖 Power 的抽象声明）
  declare powerId: string;
  declare name: string;

  constructor(sourceItem: EquippableItemInstance, amount: number = 1) {
    super(amount, PowerDuration.PERMANENT);
    this.sourceItem = sourceItem;
    // 使用 equip_<uid> 确保每个装备实例有唯一 powerId
    this.powerId = `equip_${sourceItem.uid}`;
    // 使用装备名称作为 Power 显示名称
    this.name = sourceItem.definition.name;
  }

  /** 耐久度变化时触发（可选重写） */
  onDurabilityChange(_ctx: GameContext, _oldDurability: number, _newDurability: number): void {
    // 默认无操作
  }

  /** 装备损坏时触发（可选重写） */
  onBreak(_ctx: GameContext): void {
    // 默认无操作
  }
}
