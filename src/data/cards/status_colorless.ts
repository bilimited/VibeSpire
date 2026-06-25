import { CardDefinition } from '../../card/definition';
import { CardType, TargetType } from '../../card/enums';
import { PowerDuration } from '../../power/base';
import { VulnerablePower } from '../powers/definitions';
import { DamageEffect, GainBlockEffect, DrawCardsEffect } from '../../card/effect';
import {
  TurnEndInHandComponent,
  OnDrawnComponent,
  OnDiscardedComponent,
  OnExhaustedComponent,
} from '../../card/builtin_components';
import {
  DamageAction,
  DrawCardsAction,
  ApplyPowerAction,
  GainEnergyAction,
  IndirectDamageAction,
} from '../../actions';
import { CardColor, CardRegistry } from './registry';

/**
 * 状态牌 & 诅咒牌 & 无色牌 定义
 */

// ── 状态牌 ──

export const BURN_DEF = new CardDefinition({
  cardId: 'burn', name: '灼伤', baseCost: 1,
  cardType: CardType.STATUS, targetType: TargetType.NONE,
  description: '无法打出',
  effects: [],
  components: [
    new TurnEndInHandComponent((ctx, card) => {
      ctx.action_queue.push(
        new IndirectDamageAction(card.owner!, 2),
      );
    }),
  ],
  playable: false,
});

// ── 诅咒牌 ──

export const REGRET_DEF = new CardDefinition({
  cardId: 'regret', name: '悔恨', baseCost: 1,
  cardType: CardType.CURSE, targetType: TargetType.NONE,
  description: '无法打出。回合结束时若在手牌中，获得 1 层易伤。',
  effects: [],
  components: [
    new TurnEndInHandComponent((ctx, card) => {
      ctx.action_queue.push(
        new ApplyPowerAction(card.owner!, new VulnerablePower(1, PowerDuration.TURNS, 2)),
      );
    }),
  ],
  playable: false,
});

// ── 无色牌（通用 Component 演示） ──

/** 战术：无法打出。当因效果被丢弃时，获得 1 点能量。 */
export const TACTICIAN_DEF = new CardDefinition({
  cardId: 'tactician', name: '战术', baseCost: 1,
  cardType: CardType.SKILL, targetType: TargetType.NONE,
  description: '无法打出。因效果丢弃时获得 1 能量',
  effects: [],
  components: [
    new OnDiscardedComponent((ctx, card) => {
      ctx.action_queue.push(new GainEnergyAction(card.owner!, 1));
    }, 'effect'),
  ],
  playable: false,
});

/** 本能反应：无法打出。被丢弃时（任意来源）抽 2 张牌。 */
export const REFLEX_DEF = new CardDefinition({
  cardId: 'reflex', name: '本能反应', baseCost: 1,
  cardType: CardType.SKILL, targetType: TargetType.NONE,
  description: '无法打出。被丢弃时抽 2 张牌',
  effects: [],
  components: [
    new OnDiscardedComponent((ctx, card) => {
      ctx.action_queue.push(new DrawCardsAction(card.owner!, 2));
    }, 'effect'),
  ],
  playable: false,
});

/** 顿悟：无法打出。抽到该牌时获得 1 点能量。 */
export const ENLIGHTENMENT_DEF = new CardDefinition({
  cardId: 'enlightenment', name: '顿悟', baseCost: 1,
  cardType: CardType.SKILL, targetType: TargetType.NONE,
  description: '无法打出。抽到时获得 1 能量',
  effects: [],
  components: [
    new OnDrawnComponent((ctx, card) => {
      ctx.action_queue.push(new GainEnergyAction(card.owner!, 1));
    }),
  ],
  playable: false,
});

/** 自毁：打出即消耗。被消耗时对所有敌人造成 10 点伤害。 */
export const SELF_DESTRUCT_DEF = new CardDefinition({
  cardId: 'self_destruct', name: '自毁', baseCost: 2,
  cardType: CardType.ATTACK, targetType: TargetType.NONE,
  description: '消耗时对所有敌人造成 10 点伤害',
  effects: [],
  components: [
    new OnExhaustedComponent((ctx, card) => {
      for (const enemy of ctx.enemies) {
        if (enemy.isAlive) {
          ctx.action_queue.push(new DamageAction(card.owner!, enemy, 10));
        }
      }
    }),
  ],
  exhaust: true,
  playable: false,
});

// ── 关键词演示牌（无色） ──

/** 致命打击：打出即消耗。 */
export const FATAL_STRIKE_DEF = new CardDefinition({
  cardId: 'fatal_strike', name: '致命打击', baseCost: 0,
  cardType: CardType.ATTACK, targetType: TargetType.SINGLE_ENEMY,
  description: '造成 8 点伤害。消耗。',
  effects: [new DamageEffect(8)],
  exhaust: true,
});

/** 灵体：回合结束时若在手牌中则消耗。 */
export const WRAITH_FORM_DEF = new CardDefinition({
  cardId: 'wraith_form', name: '灵体', baseCost: 0,
  cardType: CardType.SKILL, targetType: TargetType.SELF,
  description: '获得 5 点格挡。虚无。',
  effects: [new GainBlockEffect(5)],
  ethereal: true,
});

/** 蓄力防御：回合结束时留在手牌中。 */
export const CHARGING_DEFEND_DEF = new CardDefinition({
  cardId: 'charging_defend', name: '蓄力防御', baseCost: 1,
  cardType: CardType.SKILL, targetType: TargetType.SELF,
  description: '获得 7 点格挡。保留。',
  effects: [new GainBlockEffect(7)],
  retain: true,
});

/** 战前准备：战斗开始时固定出现在手牌中。 */
export const BATTLE_PREP_DEF = new CardDefinition({
  cardId: 'battle_prep', name: '战前准备', baseCost: 0,
  cardType: CardType.SKILL, targetType: TargetType.SELF,
  description: '抽 1 张牌。固有。',
  effects: [new DrawCardsEffect(1)],
  innate: true,
});

/** 所有状态/诅咒/无色牌定义列表 */
export const STATUS_COLORLESS_DEFS: CardDefinition[] = [
  BURN_DEF,
  REGRET_DEF,
  TACTICIAN_DEF,
  REFLEX_DEF,
  ENLIGHTENMENT_DEF,
  SELF_DESTRUCT_DEF,
  FATAL_STRIKE_DEF,
  WRAITH_FORM_DEF,
  CHARGING_DEFEND_DEF,
  BATTLE_PREP_DEF,
];

/** 将这些牌注册到 CardRegistry */
export function registerStatusColorlessCards(registry: CardRegistry): void {
  registry.register(BURN_DEF, CardColor.STATUS);
  registry.register(REGRET_DEF, CardColor.CURSE);
  registry.registerAll(
    [TACTICIAN_DEF, REFLEX_DEF, ENLIGHTENMENT_DEF, SELF_DESTRUCT_DEF,
     FATAL_STRIKE_DEF, WRAITH_FORM_DEF, CHARGING_DEFEND_DEF, BATTLE_PREP_DEF],
    CardColor.COLORLESS,
  );
}
