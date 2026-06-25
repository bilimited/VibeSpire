import { DamageAction } from '../../actions';
import { Companion } from '../../character/companion';
import { IntentPattern } from '../../character/enemy';
import type { IntentDef } from '../../character/enemy';
import type { GameContext } from '../../core/context';
import type { Character } from '../../character/base';

// ═══════════════════════════════════════════════════════════════
// 共用辅助函数
// ═══════════════════════════════════════════════════════════════

/** 从敌方队伍中随机选一个存活目标 */
function pickEnemyTarget(ctx: GameContext): Character | null {
  const alive = ctx.enemies.filter(e => e.isAlive);
  if (alive.length === 0) return null;
  return ctx.random.pick(alive);
}

// ═══════════════════════════════════════════════════════════════
// 随从意图定义（纯数据，不绑定实例）
// ═══════════════════════════════════════════════════════════════

const WAR_WOLF_INTENTS: IntentDef[] = [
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
];

// ═══════════════════════════════════════════════════════════════
// 随从定义（纯数据）
// ═══════════════════════════════════════════════════════════════

export interface CompanionDef {
  readonly companionId: string;
  readonly name: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly intents: readonly IntentDef[];
}

export const WAR_WOLF_DEF: CompanionDef = {
  companionId: 'war_wolf',
  name: '战狼',
  hp: 30,
  maxHp: 30,
  intents: WAR_WOLF_INTENTS,
};

/** 所有随从定义列表 */
export const ALL_COMPANION_DEFS: CompanionDef[] = [WAR_WOLF_DEF];

/** 根据 CompanionDef 创建 Companion 实例 */
export function createCompanion(def: CompanionDef): Companion {
  const companion = new Companion(def.name, def.hp, def.maxHp, def.companionId);
  companion.intentPattern = new IntentPattern(...def.intents);
  companion.nextIntent = companion.intentPattern.peekNext();
  return companion;
}
