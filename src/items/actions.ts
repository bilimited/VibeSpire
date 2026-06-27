/**
 * 物品相关 GameAction 子类
 *
 * UseItemAction   — 战斗中使用消耗品（药品/卷轴等）
 * EquipItemAction   — 装备物品到装备栏，施加装备 Power
 * UnequipItemAction — 从装备栏卸下物品，移除装备 Power
 * AddItemAction     — 将物品添加到物品栏
 * RemoveItemAction  — 从物品栏移除物品
 *
 * 所有 Action 均可在战斗内外使用（GameContext 持久存在）。
 */

import type { GameContext } from '../core/context';
import type { Player } from '../character/player';
import { GameAction, ApplyPowerAction } from '../actions';
import { PowerRemoveReason } from '../power/base';
import type { EffectContext } from '../card/effect_context';
import {
  findItemByUid,
  findEquippedByUid,
  getSlotItem,
  setSlotItem,
  clearSlotItem,
} from './inventory_slots';
import { SlotType } from './definitions';
import type { EquippableItemInstance, ItemInstance } from './instance';
import { LogCategory, LogImportance } from '../core/log_types';
import { text, name } from '../core/log_helpers';

// ═══════════════════════════════════════════════════════════
// UseItemAction
// ═══════════════════════════════════════════════════════════

export class UseItemAction extends GameAction {
  constructor(
    public player: Player,
    public itemUid: string,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    const item = findItemByUid(this.player.inventory, this.itemUid);
    if (!item || !item.isConsumable) return;

    // 构建 EffectContext，物品使用者即为目标（自我使用）
    const ec: EffectContext = {
      ctx,
      source: this.player,
      target: this.player,
    };

    // 执行消耗品效果（复用 CardEffect 体系）
    for (const effect of item.definition.effects) {
      if (effect.shouldExecute(ec)) {
        effect.execute(ec);
      }
    }

    // 减少堆叠或移除
    const hasRemaining = item.reduceStack(1);
    if (!hasRemaining) {
      const idx = this.player.inventory.items.findIndex(
        (s) => s !== null && s.uid === this.itemUid,
      );
      if (idx !== -1) {
        this.player.inventory.items[idx] = null;
      }
    }

    ctx.event_bus.publish({
      type: 'item_used',
      item,
      character: this.player,
    });

    ctx.log.entry(
      [text('  🧪 '), name(this.player.name), text(' 使用 '), name(item.definition.name)],
      LogCategory.ITEM,
      LogImportance.HIGH,
    );
  }
}

// ═══════════════════════════════════════════════════════════
// EquipItemAction
// ═══════════════════════════════════════════════════════════

/**
 * 将物品栏中的装备物品穿戴到对应槽位。
 * 如果目标槽位已被占用，自动将旧装备卸下并放入物品栏。
 */
export class EquipItemAction extends GameAction {
  constructor(
    public player: Player,
    /** 物品栏中待装备物品的 uid */
    public itemUid: string,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    const inv = this.player.inventory;

    // 查找待装备物品（可能在物品栏或已装备栏）
    const bagIdx = inv.items.findIndex((s) => s !== null && s.uid === this.itemUid);
    if (bagIdx === -1) return;
    const item = inv.items[bagIdx]!;
    if (!item.isEquippable) return;

    const equippable = item as unknown as EquippableItemInstance;
    const def = item.definition;
    const targetSlot = def.slotType!;

    // 如果目标槽位已被占用，先卸下旧装备
    const oldItem = getSlotItem(inv, targetSlot);
    if (oldItem) {
      this.unequipSilent(oldItem, ctx);
    }

    // 从物品栏移除
    inv.items[bagIdx] = null;

    // 放入装备槽位
    setSlotItem(inv, targetSlot, equippable);

    // 施加装备 Power
    const power = equippable.createPower();
    if (power) {
      new ApplyPowerAction(this.player, power).execute(ctx);
    }

    ctx.event_bus.publish({
      type: 'item_equipped',
      item: equippable,
      character: this.player,
      slot: targetSlot,
    });

    ctx.log.entry(
      [text('  ⚔️ '), name(this.player.name), text(' 装备 '), name(def.name)],
      LogCategory.ITEM,
      LogImportance.HIGH,
    );
  }

  /** 内部：卸下旧装备（不发布事件，由外层统一处理） */
  private unequipSilent(item: EquippableItemInstance, ctx: GameContext): void {
    const inv = this.player.inventory;
    const slot = item.definition.slotType!;

    // 移除装备 Power
    const powerId = `equip_${item.uid}`;
    const power = this.player.getPower(powerId);
    if (power) {
      this.player.removePower(power, ctx, PowerRemoveReason.MANUAL);
    }

    // 从装备槽位移除
    clearSlotItem(inv, slot);

    // 放入物品栏
    const freeIdx = inv.items.findIndex((s) => s === null);
    if (freeIdx !== -1) {
      inv.items[freeIdx] = item as unknown as ItemInstance;
    }
  }
}

// ═══════════════════════════════════════════════════════════
// UnequipItemAction
// ═══════════════════════════════════════════════════════════

/**
 * 从装备槽位卸下物品并放回物品栏。
 */
export class UnequipItemAction extends GameAction {
  constructor(
    public player: Player,
    /** 装备槽位类型 */
    public slot: SlotType,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    const inv = this.player.inventory;

    // 查找该槽位的装备
    const item = getSlotItem(inv, this.slot);
    if (!item) return;

    const def = item.definition;

    // 移除装备 Power
    const powerId = `equip_${item.uid}`;
    const power = this.player.getPower(powerId);
    if (power) {
      this.player.removePower(power, ctx, PowerRemoveReason.MANUAL);
    }

    // 从装备槽位移除
    clearSlotItem(inv, this.slot);

    // 放入物品栏（找空闲槽位）
    const freeIdx = inv.items.findIndex((s) => s === null);
    if (freeIdx !== -1) {
      inv.items[freeIdx] = item as unknown as ItemInstance;
    }

    ctx.event_bus.publish({
      type: 'item_unequipped',
      item,
      character: this.player,
      slot: this.slot,
    });

    ctx.log.entry(
      [text('  🔄 '), name(this.player.name), text(' 卸下 '), name(def.name)],
      LogCategory.ITEM,
      LogImportance.HIGH,
    );
  }
}

// ═══════════════════════════════════════════════════════════
// AddItemAction
// ═══════════════════════════════════════════════════════════

/**
 * 将一个新物品实例添加到玩家物品栏。
 * 如果物品栏已满，发布 inventory_full 事件但不中断流程。
 */
export class AddItemAction extends GameAction {
  constructor(
    public player: Player,
    public item: ItemInstance,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    const inv = this.player.inventory;

    // 查找空闲槽位
    const freeIdx = inv.items.findIndex((s) => s === null);
    if (freeIdx === -1) {
      ctx.event_bus.publish({
        type: 'inventory_full',
        item: this.item,
        character: this.player,
      });
      ctx.log.entry(
        [text('  ⚠️ 物品栏已满，无法获得 '), name(this.item.definition.name)],
        LogCategory.ITEM,
        LogImportance.HIGH,
      );
      return;
    }

    inv.items[freeIdx] = this.item;

    ctx.event_bus.publish({
      type: 'item_acquired',
      item: this.item,
      character: this.player,
    });

    ctx.log.entry(
      [text('  📦 '), name(this.player.name), text(' 获得 '), name(this.item.definition.name)],
      LogCategory.ITEM,
      LogImportance.HIGH,
    );
  }
}

// ═══════════════════════════════════════════════════════════
// RemoveItemAction
// ═══════════════════════════════════════════════════════════

/**
 * 从玩家物品栏移除指定物品（通过 uid 查找）。
 * 同时搜索物品栏和装备栏。
 */
export class RemoveItemAction extends GameAction {
  constructor(
    public player: Player,
    public itemUid: string,
    public reason: 'consumed' | 'broken' | 'dropped' = 'dropped',
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    const inv = this.player.inventory;
    let removed: ItemInstance | null = null;

    // 搜索物品栏
    for (let i = 0; i < inv.items.length; i++) {
      const slot = inv.items[i];
      if (slot && slot.uid === this.itemUid) {
        removed = slot;
        inv.items[i] = null;
        break;
      }
    }

    // 搜索装备栏
    if (!removed) {
      const equipped = findEquippedByUid(inv, this.itemUid);
      if (equipped) {
        // 先移除装备 Power
        const powerId = `equip_${equipped.uid}`;
        const power = this.player.getPower(powerId);
        if (power) {
          this.player.removePower(power, ctx, PowerRemoveReason.MANUAL);
        }
        clearSlotItem(inv, equipped.definition.slotType!);
        removed = equipped;
      }
    }

    if (!removed) return;

    ctx.event_bus.publish({
      type: 'item_removed',
      item: removed,
      character: this.player,
      reason: this.reason,
    });

    ctx.log.entry(
      [text('  🗑️ '), name(this.player.name), text(' 失去 '), name(removed.definition.name)],
      LogCategory.ITEM,
      LogImportance.HIGH,
    );
  }
}
