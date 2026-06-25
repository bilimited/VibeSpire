import { CardDefinition } from '../../card/definition';
import { CardType, TargetType } from '../../card/enums';
import {
  DamageEffect,
  GainBlockEffect,
  DrawCardsEffect,
  ApplyPowerEffect,
  LoseHpEffect,
  ChooseFromHandEffect,
} from '../../card/effect';
import { DrawCardsAction } from '../../actions';
import { StrengthPower, VulnerablePower, CannotDrawPower, BarricadePower, ThornsPower, FeelNoPainPower } from '../powers/definitions';
import { PowerDuration } from '../../power/base';
import { ImmolateEffect, FiendFireEffect } from './effects';
import { BURN_DEF } from './status_colorless';
import { CardColor, CardRegistry } from './registry';

/**
 * 铁甲战士 卡牌定义
 */

export const STRIKE_DEF = new CardDefinition({
  cardId: 'strike', name: '打击', baseCost: 1,
  cardType: CardType.ATTACK, targetType: TargetType.SINGLE_ENEMY,
  description: '造成 6 点伤害',
  effects: [new DamageEffect(6)],
});

export const DEFEND_DEF = new CardDefinition({
  cardId: 'defend', name: '防御', baseCost: 1,
  cardType: CardType.SKILL, targetType: TargetType.SELF,
  description: '获得 5 点格挡',
  effects: [new GainBlockEffect(5)],
});

export const BASH_DEF = new CardDefinition({
  cardId: 'bash', name: '痛击', baseCost: 2,
  cardType: CardType.ATTACK, targetType: TargetType.SINGLE_ENEMY,
  description: '造成 8 点伤害，施加 2 层易伤',
  effects: [
    new DamageEffect(8),
    new ApplyPowerEffect(() => new VulnerablePower(2, PowerDuration.TURNS, 2)),
  ],
});

export const HEAVY_STRIKE_DEF = new CardDefinition({
  cardId: 'heavy_strike', name: '重击', baseCost: 2,
  cardType: CardType.ATTACK, targetType: TargetType.SINGLE_ENEMY,
  description: '造成 14 点伤害',
  effects: [new DamageEffect(14)],
});

export const BATTLE_TRANCE_DEF = new CardDefinition({
  cardId: 'battle_trance', name: '战斗专注', baseCost: 0,
  cardType: CardType.SKILL, targetType: TargetType.SELF,
  description: '抽 3 张牌',
  effects: [
    new DrawCardsEffect(3),
    new ApplyPowerEffect(() => new CannotDrawPower(1, PowerDuration.TURNS, 1)),
  ],
});

export const RAGE_DEF = new CardDefinition({
  cardId: 'rage', name: '狂暴', baseCost: 1,
  cardType: CardType.POWER, targetType: TargetType.SELF,
  description: '获得 3 点力量',
  effects: [new ApplyPowerEffect(() => new StrengthPower(3))],
});

export const WHIRLWIND_DEF = new CardDefinition({
  cardId: 'whirlwind', name: '旋风斩', baseCost: 1,
  cardType: CardType.ATTACK, targetType: TargetType.ALL_ENEMIES,
  description: '对所有敌人造成 4 点伤害',
  effects: [new DamageEffect(4)],
});

export const RECKLESS_CHARGE_DEF = new CardDefinition({
  cardId: 'reckless_charge', name: '莽撞冲锋', baseCost: 1,
  cardType: CardType.ATTACK, targetType: TargetType.SINGLE_ENEMY,
  description: '造成 10 点伤害，失去 2 点生命',
  effects: [new DamageEffect(10), new LoseHpEffect(2)],
});

export const RAMPART_DEF = new CardDefinition({
  cardId: 'rampart', name: '壁垒', baseCost: 2,
  cardType: CardType.POWER, targetType: TargetType.SELF,
  description: '回合结束时不失去格挡',
  effects: [new ApplyPowerEffect(() => new BarricadePower())],
});

export const WARCRY_DEF = new CardDefinition({
  cardId: 'warcry', name: '战吼', baseCost: 0,
  cardType: CardType.SKILL, targetType: TargetType.SELF,
  description: '获得 4 点格挡',
  effects: [new GainBlockEffect(4)],
});

export const THORNS_DEF = new CardDefinition({
  cardId: 'thorns', name: '荆棘', baseCost: 1,
  cardType: CardType.POWER, targetType: TargetType.SELF,
  description: '获得 3 点荆棘',
  effects: [new ApplyPowerEffect(() => new ThornsPower(3))],
});

export const PREPARE_DEF = new CardDefinition({
  cardId: 'prepare', name: '早有准备', baseCost: 1,
  cardType: CardType.SKILL, targetType: TargetType.SELF,
  description: '抽 2 张牌，选择手牌中的 2 张弃掉',
  effects: [new DrawCardsEffect(2), new ChooseFromHandEffect(2, 'discard')],
});

export const BURNING_PACT_DEF = new CardDefinition({
  cardId: 'burning_pact', name: '燃烧契约', baseCost: 1,
  cardType: CardType.SKILL, targetType: TargetType.SELF,
  description: '消耗手牌中的 1 张牌，抽 2 张牌',
  effects: [
    new ChooseFromHandEffect(1, 'exhaust', (source) => [new DrawCardsAction(source, 2)]),
  ],
});

export const FEEL_NO_PAIN_DEF = new CardDefinition({
  cardId: 'feel_no_pain', name: '无惧疼痛', baseCost: 1,
  cardType: CardType.POWER, targetType: TargetType.SELF,
  description: '每消耗一张牌，获得 3 点格挡',
  effects: [new ApplyPowerEffect(() => new FeelNoPainPower(3))],
});

export const FIEND_FIRE_DEF = new CardDefinition({
  cardId: 'fiend_fire', name: '恶魔之焰', baseCost: 1,
  cardType: CardType.ATTACK, targetType: TargetType.SINGLE_ENEMY,
  description: '消耗所有手牌，每消耗一张牌造成 7 点伤害',
  effects: [new FiendFireEffect(7)],
});

export const IMMOLATE_DEF = new CardDefinition({
  cardId: 'immolate', name: '燔祭', baseCost: 2,
  cardType: CardType.ATTACK, targetType: TargetType.ALL_ENEMIES,
  description: '对所有敌人造成 21 点伤害，将一张灼伤添加到抽牌堆',
  effects: [new ImmolateEffect(BURN_DEF)],
});

/** 所有铁甲战士卡牌定义列表 */
export const IRONCLAD_DEFS: CardDefinition[] = [
  STRIKE_DEF,
  DEFEND_DEF,
  BASH_DEF,
  HEAVY_STRIKE_DEF,
  BATTLE_TRANCE_DEF,
  RAGE_DEF,
  WHIRLWIND_DEF,
  RECKLESS_CHARGE_DEF,
  RAMPART_DEF,
  WARCRY_DEF,
  THORNS_DEF,
  PREPARE_DEF,
  BURNING_PACT_DEF,
  FEEL_NO_PAIN_DEF,
  FIEND_FIRE_DEF,
  IMMOLATE_DEF,
];

/** 将这些牌注册到 CardRegistry */
export function registerIroncladCards(registry: CardRegistry): void {
  registry.registerAll(IRONCLAD_DEFS, CardColor.IRONCLAD);
}
