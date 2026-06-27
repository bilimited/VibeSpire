import { Power, PowerDuration, BattleScopedPower } from '../../power/base';
import type { GameContext } from '../../core/context';
import type { AnyGameEvent } from '../../events';
import { LoseHpAction, GainBlockAction } from '../../actions';

/**
 * 通用 Power 子类定义
 *
 * 这些 Power 与特定角色无关，可被任意卡牌效果施加。
 */

export class StrengthPower extends BattleScopedPower {
  powerId = 'strength';
  name = '力量';

  modifyDamageDealt(_ctx: GameContext, damage: number): number {
    return damage + this.amount;
  }
}

export class VulnerablePower extends BattleScopedPower {
  powerId = 'vulnerable';
  name = '易伤';

  modifyDamageTaken(_ctx: GameContext, damage: number): number {
    return Math.floor(damage * 1.5);
  }
}

export class DexterityPower extends BattleScopedPower {
  powerId = 'dexterity';
  name = '敏捷';

  modifyBlockGained(_ctx: GameContext, block: number): number {
    return block + this.amount;
  }
}

export class CannotDrawPower extends BattleScopedPower {
  powerId = 'cannot_draw';
  name = '不可抽牌';

  canDraw(_ctx: GameContext): boolean {
    return false;
  }
}

export class ThornsPower extends BattleScopedPower {
  powerId = 'thorns';
  name = '荆棘';

  onEvent(ctx: GameContext, event: AnyGameEvent): void {
    if (event.type === 'attacked' && event.target === this.owner) {
      ctx.action_queue.push(
        new LoseHpAction(event.source, this.amount),
      );
    }
  }
}

export class BarricadePower extends BattleScopedPower {
  powerId = 'barricade';
  name = '壁垒';

  shouldRetainBlock(_ctx: GameContext): boolean {
    return true;
  }
}

export class FeelNoPainPower extends BattleScopedPower {
  powerId = 'feel_no_pain';
  name = '无惧疼痛';

  onEvent(ctx: GameContext, event: AnyGameEvent): void {
    if (
      event.type === 'card_exhausted' &&
      this.owner &&
      event.character === this.owner
    ) {
      ctx.action_queue.push(
        new GainBlockAction(this.owner, this.amount),
      );
    }
  }
}
