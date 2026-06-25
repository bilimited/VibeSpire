import { BattleFactory } from '../battle/factory';
import type { BattleConfig, BattleInitResult } from '../battle/factory';
import { createEnemyRegistry, createCompanionRegistry } from '../data/index';

// 卡牌定义从 cards/ 模块导入
import {
  BASH_DEF, HEAVY_STRIKE_DEF, BATTLE_TRANCE_DEF,
  RECKLESS_CHARGE_DEF, RAMPART_DEF, THORNS_DEF, BURNING_PACT_DEF,
} from '../data/cards/ironclad';

// ═══════════════════════════════════════════════════════════════
// 预置战斗配置
// ═══════════════════════════════════════════════════════════════

/** 测试用战斗配置 */
export const TEST_BATTLE: BattleConfig = {
  playerName: '铁甲战士',
  playerHp: 72,
  playerMaxHp: 72,
  deck: [
    BASH_DEF,
    HEAVY_STRIKE_DEF,
    BATTLE_TRANCE_DEF,
    RECKLESS_CHARGE_DEF,
    RAMPART_DEF,
    THORNS_DEF,
    BURNING_PACT_DEF,
  ],
  enemyIds: ['puppet', 'sentry'],
  companionIds: ['war_wolf'],
};

// ═══════════════════════════════════════════════════════════════
// 入口
// ═══════════════════════════════════════════════════════════════

const enemyRegistry = createEnemyRegistry();
const companionRegistry = createCompanionRegistry();
const factory = new BattleFactory(enemyRegistry, companionRegistry);

export function buildBattle(): BattleInitResult {
  return factory.create(TEST_BATTLE);
}
