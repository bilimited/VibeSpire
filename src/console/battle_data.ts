import {
  DamageAction,
  GainBlockAction,
  ApplyPowerAction,
} from '../actions';
import type { GameAction } from '../actions';
import { CardZone } from '../card/enums';
import { CardInstance } from '../card/instance';
import { PowerDuration } from '../power/base';
import { VulnerablePower } from '../data/powers/definitions';
import { Player } from '../character/player';
import { Enemy, IntentPattern } from '../character/enemy';
import { Companion } from '../character/companion';
import type { Character } from '../character/base';
import { BattleState } from '../battle/state';
import { BattleEngine } from '../battle/engine';
import { ActionQueue } from '../core/action_queue';
import { EventBus } from '../core/event_bus';
import { Random } from '../core/random';
import type { GameContext } from '../core/context';
import { createGameLogger } from '../core/logger';
import { AddCardAction } from '../actions';

// 卡牌定义从 cards/ 模块导入
import {
  BASH_DEF, HEAVY_STRIKE_DEF, BATTLE_TRANCE_DEF,
  RECKLESS_CHARGE_DEF, RAMPART_DEF, THORNS_DEF, BURNING_PACT_DEF,
} from '../data/cards/ironclad';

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

  const puppet = new Enemy('木偶', 100, 100);
  puppet.intentPattern = new IntentPattern(
    {
      description: '发呆',
      actions: [new GainBlockAction(puppet, 5)],
    },
  );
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

  deck.forEach((c) => {
    new AddCardAction(c, player, CardZone.DRAW_PILE).execute(ctx);
  });

  const engine = new BattleEngine(ctx);
  return { ctx, engine };
}
