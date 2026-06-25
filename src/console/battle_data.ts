import {
  DamageAction,
  DrawCardsAction,
  GainBlockAction,
  ApplyPowerAction,
  LoseHpAction,
  AddCardAction,
  IndirectDamageAction,
  GainEnergyAction,
  ExhaustCardAction,
} from '../actions';
import type { GameAction } from '../actions';
import { CardType, TargetType, CardZone } from '../card/enums';
import { CardDefinition } from '../card/definition';
import { CardInstance } from '../card/instance';
import {
  CardEffect,
  DamageEffect,
  GainBlockEffect,
  DrawCardsEffect,
  ApplyPowerEffect,
  LoseHpEffect,
  ChooseFromHandEffect,
} from '../card/effect';
import type { EffectContext } from '../card/effect_context';
import { resolveTargets } from '../card/effect_context';
import { Power, PowerDuration } from '../power/base';
import { Player } from '../character/player';
import { Enemy, IntentPattern } from '../character/enemy';
import type { ActionResolver } from '../character/enemy';
import { Companion } from '../character/companion';
import type { Character } from '../character/base';
import { BattleState } from '../battle/state';
import { BattleEngine } from '../battle/engine';
import { ActionQueue } from '../core/action_queue';
import { EventBus } from '../core/event_bus';
import { Random } from '../core/random';
import type { GameContext } from '../core/context';
import { createGameLogger } from '../core/logger';
import type { AnyGameEvent } from '../events';
import {
  TurnEndInHandComponent,
  OnDrawnComponent,
  OnDiscardedComponent,
  OnExhaustedComponent,
} from '../card/builtin_components';

// ═══════════════════════════════════════════════════════════════
// 自定义 Power
// ═══════════════════════════════════════════════════════════════

export class StrengthPower extends Power {
  powerId = 'strength';
  name = '力量';

  modifyDamageDealt(_ctx: GameContext, damage: number): number {
    return damage + this.amount;
  }
}

export class VulnerablePower extends Power {
  powerId = 'vulnerable';
  name = '易伤';

  modifyDamageTaken(_ctx: GameContext, damage: number): number {
    return Math.floor(damage * 1.5);
  }
}

export class DexterityPower extends Power {
  powerId = 'dexterity';
  name = '敏捷';

  modifyBlockGained(_ctx: GameContext, block: number): number {
    return block + this.amount;
  }
}

export class CannotDrawPower extends Power {
  powerId = 'cannot_draw';
  name = '不可抽牌';

  canDraw(_ctx: GameContext): boolean {
    return false;
  }
}

export class ThornsPower extends Power {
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

export class BarricadePower extends Power {
  powerId = 'barricade';
  name = '壁垒';

  shouldRetainBlock(_ctx: GameContext): boolean {
    return true;
  }
}

export class FeelNoPainPower extends Power {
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

// ═══════════════════════════════════════════════════════════════
// 自定义卡牌效果
// ═══════════════════════════════════════════════════════════════

export class ImmolateEffect extends CardEffect {
  constructor() {
    super();
  }

  execute(ec: EffectContext): void {
    for (const t of resolveTargets(ec.target)) {
      ec.ctx.action_queue.push(new DamageAction(ec.source, t, 21));
    }
    const burnCard = new CardInstance(BURN_DEF);
    ec.ctx.action_queue.push(
      new AddCardAction(burnCard, ec.source, CardZone.DRAW_PILE),
    );
  }
}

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
}

// ═══════════════════════════════════════════════════════════════
// 卡牌模板
// ═══════════════════════════════════════════════════════════════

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

export const BURN_DEF = new CardDefinition({
  cardId: 'burn', name: '灼伤', baseCost: 1,
  cardType: CardType.STATUS, targetType: TargetType.NONE,
  description: '无法被打出',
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

export const IMMOLATE_DEF = new CardDefinition({
  cardId: 'immolate', name: '燔祭', baseCost: 2,
  cardType: CardType.ATTACK, targetType: TargetType.ALL_ENEMIES,
  description: '对所有敌人造成 21 点伤害，将一张灼伤添加到抽牌堆',
  effects: [new ImmolateEffect()],
});

// ═══════════════════════════════════════════════════════════════
// 示例卡牌 —— 通用 Component 验证
// ═══════════════════════════════════════════════════════════════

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
    },'effect'),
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

// ═══════════════════════════════════════════════════════════════
// 关键词演示卡牌
// ═══════════════════════════════════════════════════════════════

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

// ═══════════════════════════════════════════════════════════════
// 战斗场景构建
// ═══════════════════════════════════════════════════════════════

/** Pick a random alive target from the player's team (player + companions). */
function pickPlayerTeamTarget(ctx: GameContext): Character | null {
  const candidates = [ctx.player, ...ctx.companions].filter(c => c.isAlive);
  if (candidates.length === 0) return null;
  return ctx.random.pick(candidates);
}

/** Pick a random alive enemy target for companion attacks. */
function pickEnemyTarget(ctx: GameContext): Character | null {
  const alive = ctx.enemies.filter(e => e.isAlive);
  if (alive.length === 0) return null;
  return ctx.random.pick(alive);
}

export function buildBattle(): { ctx: GameContext; engine: BattleEngine } {
  const player = new Player('铁甲战士', 72, 72);

  const deck: CardInstance[] = [
    new CardInstance(BASH_DEF),
    new CardInstance(HEAVY_STRIKE_DEF),
    new CardInstance(BATTLE_TRANCE_DEF),
    new CardInstance(RECKLESS_CHARGE_DEF),
    new CardInstance(RAMPART_DEF),
    new CardInstance(THORNS_DEF),
    new CardInstance(BURNING_PACT_DEF),

  ];

  //for (const c of deck) c.owner = player;
  //player.drawPile = [...deck];

  
  player.hand = [];
  player.discardPile = [];

  // ── 敌人 ──
  const cultist = new Enemy('邪教徒', 46, 46);
  cultist.intentPattern = new IntentPattern(
    {
      description: '攻击 6 点',
      actions: (ctx, self) => {
        const t = pickPlayerTeamTarget(ctx);
        return t ? [new DamageAction(self, t, 6)] : [];
      },
    },
    {
      description: '攻击 8 点',
      actions: (ctx, self) => {
        const t = pickPlayerTeamTarget(ctx);
        return t ? [new DamageAction(self, t, 8)] : [];
      },
    },
    {
      description: '攻击 6 点，施加 1 层易伤',
      actions: (ctx, self) => {
        const t = pickPlayerTeamTarget(ctx);
        if (!t) return [];
        return [
          new DamageAction(self, t, 6),
          new ApplyPowerAction(t, new VulnerablePower(1, PowerDuration.TURNS, 2)),
        ];
      },
    },
    {
      description: '攻击 10 点',
      actions: (ctx, self) => {
        const t = pickPlayerTeamTarget(ctx);
        return t ? [new DamageAction(self, t, 10)] : [];
      },
    },
  );
  cultist.nextIntent = cultist.intentPattern.peekNext();

  const sentry = new Enemy('哨卫', 34, 34);
  sentry.intentPattern = new IntentPattern(
    {
      description: '攻击 5 点',
      actions: (ctx, self) => {
        const t = pickPlayerTeamTarget(ctx);
        return t ? [new DamageAction(self, t, 5)] : [];
      },
    },
    {
      description: '防御 (格挡 +5) + 攻击 5 点',
      actions: (ctx, self) => {
        const t = pickPlayerTeamTarget(ctx);
        const acts: GameAction[] = [new GainBlockAction(self, 5)];
        if (t) acts.push(new DamageAction(self, t, 5));
        return acts;
      },
    },
  );
  sentry.nextIntent = sentry.intentPattern.peekNext();

  const puppet = new Enemy('木偶',100,100);
  puppet.intentPattern = new IntentPattern(
    {
      description: '发呆',
      actions: [new GainBlockAction(puppet, 5),]
    },
  )
  puppet.nextIntent = puppet.intentPattern.peekNext();

  // ── 随从 ──
  const wolf = new Companion('战狼', 30, 30);
  wolf.intentPattern = new IntentPattern(
    {
      description: '撕咬 7 点',
      actions: (ctx, self) => {
        const t = pickEnemyTarget(ctx);
        return t ? [new DamageAction(self, t, 7)] : [];
      },
    },
    {
      description: '猛扑 5 点 x2',
      actions: (ctx, self) => {
        const t = pickEnemyTarget(ctx);
        if (!t) return [];
        return [new DamageAction(self, t, 5), new DamageAction(self, t, 5)];
      },
    },
  );
  wolf.nextIntent = wolf.intentPattern.peekNext();

  // ── 组装 ──
  const battleState = new BattleState();
  const ctx: GameContext = {
    player,
    companions: [wolf],
    enemies: [puppet, sentry],
    action_queue: new ActionQueue(),
    event_bus: new EventBus(),
    random: new Random(42),
    battle_state: battleState,
    log: createGameLogger(() => battleState.turnNumber),
  };

  deck.forEach((c)=>{
    new AddCardAction(c,player,CardZone.DRAW_PILE).execute(ctx);
  })

  const engine = new BattleEngine(ctx);
  return { ctx, engine };
}
