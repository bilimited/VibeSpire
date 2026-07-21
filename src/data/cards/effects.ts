import type { EffectContext } from '../../card/effect_context';
import { resolveTargets } from '../../card/effect_context';
import { CardEffect } from '../../card/effect';
import { CardInstance } from '../../card/instance';
import type { CardDefinition } from '../../card/definition';
import { CardZone } from '../../card/enums';
import { DamageAction, AddCardAction, ExhaustCardAction } from '../../actions';

/**
 * 自定义卡牌效果 — 无法用基础效果组合表达的复杂效果。
 */

/** 燔祭：对所有敌人造成21点伤害，将一张灼伤加入抽牌堆。 */
export class ImmolateEffect extends CardEffect {
  /** 要加入牌堆的卡牌模板（由调用方注入，避免循环依赖） */
  private burnDef: CardDefinition;

  constructor(burnDef: CardDefinition) {
    super();
    this.burnDef = burnDef;
  }

  execute(ec: EffectContext): void {
    for (const t of resolveTargets(ec.target)) {
      ec.ctx.action_queue.push(new DamageAction(ec.source, t, 21));
    }
    const burnCard = new CardInstance(this.burnDef);
    ec.ctx.action_queue.push(
      new AddCardAction(burnCard, ec.source, CardZone.DRAW_PILE),
    );
  }

  clone(): ImmolateEffect {
    return new ImmolateEffect(this.burnDef);
  }
}

/** 恶魔之焰：消耗所有手牌，每消耗一张造成指定伤害。 */
export class FiendFireEffect extends CardEffect {
  private damagePerCard: number;

  constructor(damagePerCard: number = 7) {
    super();
    this.damagePerCard = damagePerCard;
  }

  execute(ec: EffectContext): void {
    const source = ec.source;
    const handCards = [...source.hand];
    const count = handCards.length;

    for (const card of handCards) {
      ec.ctx.action_queue.push(new ExhaustCardAction(card, source));
    }

    for (const t of resolveTargets(ec.target)) {
      for (let i = 0; i < count; i++) {
        ec.ctx.action_queue.push(
          new DamageAction(source, t, this.damagePerCard),
        );
      }
    }
  }

  clone(): FiendFireEffect {
    return new FiendFireEffect(this.damagePerCard);
  }
}
