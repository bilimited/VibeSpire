/**
 * 物品相关 GameAction 子类
 *
 * UseItemAction — 战斗中使用消耗品（药品/卷轴等）。
 * 消耗品效果复用 CardEffect 体系，物品仅可在战斗中使用。
 * 装备/卸下只在战斗外进行，走 RunState 方法而非 Action。
 */

import type { GameContext } from '../core/context';
import type { Player } from '../character/player';
import { GameAction } from '../actions';
import type { EffectContext } from '../card/effect_context';
import { findItemByUid } from './inventory_slots';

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
    } as any);
  }
}
