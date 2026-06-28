import type { GameContext } from '../core/context';
import type { AnyGameEvent } from '../events';
import type { Character } from '../character/base';
import type { CardInstance } from '../card/instance';

/**
 * 语义分类：区分 Power 的性质（Buff / 装备 / 特性），与生命周期无关。
 *
 * - BUFF：卡牌或技能施加的临时增益/减益（力量、易伤、壁垒等）
 * - EQUIPMENT：装备提供的持续效果（铁剑、皮甲等）
 * - TRAIT：角色固有特性（未来扩展：种族天赋、职业被动等）
 *
 * 用于过滤，例如 "所有正面 Buff 翻倍" 或 "免疫负面 Buff"
 * 不应影响 EQUIPMENT 或 TRAIT 类 Power。
 */
export enum PowerCategory {
  BUFF = 'BUFF',
  EQUIPMENT = 'EQUIPMENT',
  TRAIT = 'TRAIT',
}

export enum PowerDuration {
  PERMANENT = 'PERMANENT',
  TURNS = 'TURNS',
  ONE_SHOT = 'ONE_SHOT',
}

export enum PowerRemoveReason {
  EXPIRED = 'EXPIRED',
  REPLACED = 'REPLACED',
  CLEANSED = 'CLEANSED',
  MANUAL = 'MANUAL',
  DEATH = 'DEATH',
  BATTLE_END = 'BATTLE_END',
}

export abstract class Power {
  abstract powerId: string;
  abstract name: string;

  amount: number;
  duration: PowerDuration;
  turnsRemaining: number;
  owner: Character | null = null;
  eventHandler: ((event: AnyGameEvent) => void) | null = null;

  /**
   * Semantic category of this Power (BUFF, EQUIPMENT, TRAIT).
   * Used for filtering — e.g. "double all positive Buffs" should only
   * affect BUFF powers, not equipment or trait effects.
   */
  abstract category: PowerCategory;

  /**
   * If true, this Power is automatically removed at the end of each battle.
   * Card-granted buffs/debuffs should set this to true; equipment/relic
   * powers should leave it false.
   */
  battleScoped: boolean = false;

  constructor(
    amount: number = 1,
    duration: PowerDuration = PowerDuration.PERMANENT,
    turns: number = 0,
  ) {
    this.amount = amount;
    this.duration = duration;
    this.turnsRemaining = turns;
  }

  // ── Lifecycle ────────────────────────────────────────

  onApply(_ctx: GameContext): void {}

  onRemove(_ctx: GameContext, _reason: PowerRemoveReason): void {}

  onStack(_ctx: GameContext, amount: number): void {
    this.amount += amount;
  }

  onTurnStart(_ctx: GameContext): void {}

  onTurnEnd(ctx: GameContext): void {
    if (this.duration === PowerDuration.TURNS) {
      this.turnsRemaining -= 1;
      if (this.turnsRemaining <= 0 && this.owner) {
        this.owner.removePower(this, ctx, PowerRemoveReason.EXPIRED);
      }
    }
  }

  onEvent(_ctx: GameContext, _event: AnyGameEvent): void {}

  // ── Numeric hooks (identity by default) ──────────────

  modifyDamageDealt(_ctx: GameContext, damage: number): number {
    return damage;
  }

  modifyDamageTaken(_ctx: GameContext, damage: number): number {
    return damage;
  }

  modifyBlockGained(_ctx: GameContext, block: number): number {
    return block;
  }

  modifyCardCost(_ctx: GameContext, _card: CardInstance, cost: number): number {
    return cost;
  }

  modifyDrawCount(_ctx: GameContext, count: number): number {
    return count;
  }

  // ── Rule hooks (permissive by default) ───────────────

  canDraw(_ctx: GameContext): boolean {
    return true;
  }

  canPlayCard(_ctx: GameContext, _card: CardInstance): boolean {
    return true;
  }

  shouldRetainBlock(_ctx: GameContext): boolean {
    return false;
  }

  modifyPlayCount(_ctx: GameContext, _card: CardInstance): number {
    return 1;
  }

  shouldExhaustCard(_ctx: GameContext, _card: CardInstance): boolean {
    return false;
  }
}

/**
 * Base class for Powers that should be automatically removed at battle end.
 *
 * Card-granted buffs/debuffs (Barricade, Strength, Thorns, etc.) extend this
 * so they don't persist across battles. Equipment powers and other permanent
 * effects extend Power directly.
 */
export abstract class BattleScopedPower extends Power {
  category = PowerCategory.BUFF;
  battleScoped = true;
}
