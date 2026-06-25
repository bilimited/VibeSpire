import type { GameAction } from '../../actions';
import { DamageAction, GainBlockAction, ApplyPowerAction } from '../../actions';
import { Enemy, IntentPattern } from '../../character/enemy';
import type { IntentDef } from '../../character/enemy';
import { PowerDuration } from '../../power/base';
import { VulnerablePower } from '../powers/definitions';
import type { GameContext } from '../../core/context';
import type { Character } from '../../character/base';

// ═══════════════════════════════════════════════════════════════
// 共用辅助函数
// ═══════════════════════════════════════════════════════════════

/** 从玩家队伍（玩家 + 随从）中随机选一个存活目标 */
function pickPlayerTeamTarget(ctx: GameContext): Character | null {
  const candidates = [ctx.player, ...ctx.companions].filter(c => c.isAlive);
  if (candidates.length === 0) return null;
  return ctx.random.pick(candidates);
}

// ═══════════════════════════════════════════════════════════════
// 敌人意图定义（纯数据，不绑定实例）
// ═══════════════════════════════════════════════════════════════

const CULTIST_INTENTS: IntentDef[] = [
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
];

const SENTRY_INTENTS: IntentDef[] = [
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
];

const PUPPET_INTENTS: IntentDef[] = [
  {
    description: '发呆',
    actions: (ctx, self) => [new GainBlockAction(self, 5)],
  },
];

// ═══════════════════════════════════════════════════════════════
// 敌人定义（纯数据）—— 不依赖 GameContext，可被注册中心缓存
// ═══════════════════════════════════════════════════════════════

export interface EnemyDef {
  readonly enemyId: string;
  readonly name: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly intents: readonly IntentDef[];
}

export const CULTIST_DEF: EnemyDef = {
  enemyId: 'cultist',
  name: '邪教徒',
  hp: 46,
  maxHp: 46,
  intents: CULTIST_INTENTS,
};

export const SENTRY_DEF: EnemyDef = {
  enemyId: 'sentry',
  name: '哨卫',
  hp: 34,
  maxHp: 34,
  intents: SENTRY_INTENTS,
};

export const PUPPET_DEF: EnemyDef = {
  enemyId: 'puppet',
  name: '木偶',
  hp: 100,
  maxHp: 100,
  intents: PUPPET_INTENTS,
};

/** 所有敌人定义列表 */
export const ALL_ENEMY_DEFS: EnemyDef[] = [CULTIST_DEF, SENTRY_DEF, PUPPET_DEF];

/** 根据 EnemyDef 创建 Enemy 实例 */
export function createEnemy(def: EnemyDef): Enemy {
  const pattern = new IntentPattern(...def.intents);
  const enemy = new Enemy(def.name, def.hp, def.maxHp, pattern, def.enemyId);
  enemy.nextIntent = pattern.peekNext();
  return enemy;
}
