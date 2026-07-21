import {
  DamageAction,
  GainBlockAction,
  DrawCardsAction,
  ApplyPowerAction,
  GainEnergyAction,
  LoseHpAction,
  HealAction,
  PendingChoiceAction,
  DiscardCardAction,
  ExhaustCardAction,
  type GameAction,
} from '../actions';
import type { Power } from '../power/base';
import type { EffectContext, ConditionFn } from './effect_context';
import { resolveTargets } from './effect_context';
import { PromptType } from '../core/prompt';
import type { PlayerPrompt, ChoiceResult } from '../core/prompt';
import type { GameContext } from '../core/context';
import type { Character } from '../character/base';

// ── Base ────────────────────────────────────────────────

export abstract class CardEffect {
  condition: ConditionFn | null;

  constructor(condition: ConditionFn | null = null) {
    this.condition = condition;
  }

  shouldExecute(ec: EffectContext): boolean {
    return !this.condition || this.condition(ec);
  }

  abstract execute(ec: EffectContext): void;
  abstract clone(): CardEffect;
}

// ── Concrete Effects ────────────────────────────────────

export class DamageEffect extends CardEffect {
  private amount: number;

  constructor(amount: number, condition: ConditionFn | null = null) {
    super(condition);
    this.amount = amount;
  }

  execute(ec: EffectContext): void {
    for (const t of resolveTargets(ec.target)) {
      ec.ctx.action_queue.push(
        new DamageAction(ec.source, t, this.amount),
      );
    }
  }

  clone(): DamageEffect {
    return new DamageEffect(this.amount, this.condition);
  }
}

export class GainBlockEffect extends CardEffect {
  private amount: number;

  constructor(amount: number, condition: ConditionFn | null = null) {
    super(condition);
    this.amount = amount;
  }

  execute(ec: EffectContext): void {
    ec.ctx.action_queue.push(new GainBlockAction(ec.source, this.amount));
  }

  clone(): GainBlockEffect {
    return new GainBlockEffect(this.amount, this.condition);
  }
}

export class DrawCardsEffect extends CardEffect {
  private count: number;

  constructor(count: number, condition: ConditionFn | null = null) {
    super(condition);
    this.count = count;
  }

  execute(ec: EffectContext): void {
    ec.ctx.action_queue.push(
      new DrawCardsAction(ec.source, this.count),
    );
  }

  clone(): DrawCardsEffect {
    return new DrawCardsEffect(this.count, this.condition);
  }
}

export class ApplyPowerEffect extends CardEffect {
  private powerFactory: () => Power;

  constructor(
    powerFactory: () => Power,
    condition: ConditionFn | null = null,
  ) {
    super(condition);
    this.powerFactory = powerFactory;
  }

  execute(ec: EffectContext): void {
    for (const t of resolveTargets(ec.target)) {
      ec.ctx.action_queue.push(
        new ApplyPowerAction(t, this.powerFactory()),
      );
    }
  }

  clone(): ApplyPowerEffect {
    return new ApplyPowerEffect(this.powerFactory, this.condition);
  }
}

export class GainEnergyEffect extends CardEffect {
  private amount: number;

  constructor(amount: number, condition: ConditionFn | null = null) {
    super(condition);
    this.amount = amount;
  }

  execute(ec: EffectContext): void {
    ec.ctx.action_queue.push(
      new GainEnergyAction(ec.source, this.amount),
    );
  }

  clone(): GainEnergyEffect {
    return new GainEnergyEffect(this.amount, this.condition);
  }
}

export class LoseHpEffect extends CardEffect {
  private amount: number;

  constructor(amount: number, condition: ConditionFn | null = null) {
    super(condition);
    this.amount = amount;
  }

  execute(ec: EffectContext): void {
    ec.ctx.action_queue.push(
      new LoseHpAction(ec.source, this.amount),
    );
  }

  clone(): LoseHpEffect {
    return new LoseHpEffect(this.amount, this.condition);
  }
}

export class HealEffect extends CardEffect {
  private amount: number;

  constructor(amount: number, condition: ConditionFn | null = null) {
    super(condition);
    this.amount = amount;
  }

  execute(ec: EffectContext): void {
    ec.ctx.action_queue.push(
      new HealAction(ec.source, this.amount),
    );
  }

  clone(): HealEffect {
    return new HealEffect(this.amount, this.condition);
  }
}

// ── Hand-interaction Effect ─────────────────────────────

const HAND_ACTION_LABELS: Record<HandCardAction, string> = {
  discard: '弃掉',
  exhaust: '消耗',
};

export type HandCardAction = 'discard' | 'exhaust';

/**
 * Prompt the player to choose N cards from hand and apply an action to each.
 * Optionally chain extra actions after the chosen cards are processed.
 */
export class ChooseFromHandEffect extends CardEffect {
  private count: number;
  private cardAction: HandCardAction;
  private afterFn: ((source: Character) => GameAction[]) | null;

  constructor(
    count: number,
    cardAction: HandCardAction,
    afterFn?: (source: Character) => GameAction[],
    condition?: ConditionFn,
  ) {
    super(condition ?? null);
    this.count = count;
    this.cardAction = cardAction;
    this.afterFn = afterFn ?? null;
  }

  execute(ec: EffectContext): void {
    const actionLabel = HAND_ACTION_LABELS[this.cardAction];
    const self = this;

    const onChosen = (
      result: ChoiceResult,
      _ctx: GameContext,
    ): GameAction[] => {
      const actions: GameAction[] = [];
      for (const card of result.chosenCards) {
        if (self.cardAction === 'discard') {
          actions.push(new DiscardCardAction(card, ec.source));
        } else {
          actions.push(new ExhaustCardAction(card, ec.source));
        }
      }
      if (self.afterFn) {
        actions.push(...self.afterFn(ec.source));
      }
      return actions;
    };

    const prompt: PlayerPrompt = {
      promptType: PromptType.CHOOSE_FROM_HAND,
      source: ec.source,
      minChoices: this.count,
      maxChoices: this.count,
      message: `选择 ${this.count} 张手牌${actionLabel}`,
      filter: null,
    };

    ec.ctx.action_queue.push(new PendingChoiceAction(prompt, onChosen));
  }

  clone(): ChooseFromHandEffect {
    return new ChooseFromHandEffect(
      this.count,
      this.cardAction,
      this.afterFn ?? undefined,
      this.condition ?? undefined,
    );
  }
}

// ── Repeat Effect ───────────────────────────────────────

/**
 * Deal damage to each target N times, where N can be a fixed number
 * or a function computed from EffectContext (e.g. hand size).
 */
export class RepeatDamageEffect extends CardEffect {
  private timesFactory: ((ec: EffectContext) => number) | number;
  private damagePerHit: number;

  constructor(
    times: number | ((ec: EffectContext) => number),
    damagePerHit: number,
    condition?: ConditionFn,
  ) {
    super(condition ?? null);
    this.timesFactory = times;
    this.damagePerHit = damagePerHit;
  }

  execute(ec: EffectContext): void {
    const count =
      typeof this.timesFactory === 'function'
        ? this.timesFactory(ec)
        : this.timesFactory;

    for (const t of resolveTargets(ec.target)) {
      for (let i = 0; i < count; i++) {
        ec.ctx.action_queue.push(
          new DamageAction(ec.source, t, this.damagePerHit),
        );
      }
    }
  }

  clone(): RepeatDamageEffect {
    return new RepeatDamageEffect(
      this.timesFactory,
      this.damagePerHit,
      this.condition ?? undefined,
    );
  }
}
