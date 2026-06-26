/**
 * 物品相关 GameAction 子类
 *
 * UseItemAction — 战斗中使用消耗品（药品/卷轴等）。
 * 装备/卸下只在战斗外进行，走 RunState 方法而非 Action。
 */

import type { GameContext } from '../core/context';
import type { Character } from '../character/base';
import type { Player } from '../character/player';
import { GameAction, ApplyPowerAction, HealAction, GainBlockAction,
         GainEnergyAction, DrawCardsAction, DamageAction } from '../actions';
import { ItemUseTiming } from './definitions';
import { findItemByUid } from './inventory_slots';

// ═══════════════════════════════════════════════════════════
// UseItemAction
// ═══════════════════════════════════════════════════════════

export class UseItemAction extends GameAction {
  constructor(
    public player: Player,
    public itemUid: string,
    /** 消耗品效果目标（仅 deal_damage 需要） */
    public effectTarget?: Character,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    const item = findItemByUid(this.player.inventory, this.itemUid);
    if (!item || !item.isConsumable) return;

    const def = item.definition;

    // 检查使用时机
    if (def.useTiming === ItemUseTiming.BATTLE_ONLY) {
      // BATTLE_ONLY 仅战斗中使用，总是允许（因为在 ActionQueue 中执行）
    }

    // 执行消耗品效果
    for (const effect of def.consumableEffects) {
      switch (effect.effectType) {
        case 'heal':
          ctx.action_queue.push(
            new HealAction(this.player, effect.amount ?? 0),
          );
          break;
        case 'gain_block':
          ctx.action_queue.push(
            new GainBlockAction(this.player, effect.amount ?? 0),
          );
          break;
        case 'gain_energy':
          ctx.action_queue.push(
            new GainEnergyAction(this.player, effect.amount ?? 0),
          );
          break;
        case 'draw_cards':
          ctx.action_queue.push(
            new DrawCardsAction(this.player, effect.amount ?? 0),
          );
          break;
        case 'apply_power':
          if (effect.powerFactory) {
            const power = effect.powerFactory();
            ctx.action_queue.push(
              new ApplyPowerAction(this.player, power),
            );
          }
          break;
        case 'deal_damage':
          if (this.effectTarget) {
            ctx.action_queue.push(
              new DamageAction(this.player, this.effectTarget, effect.amount ?? 0),
            );
          }
          break;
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
    } as any);
  }
}
