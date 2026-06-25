import type { BattleConfig } from '../battle/factory.js';
import type { MapNode } from './types.js';

// 所有战斗定义从统一入口导入
import {
  BASH_DEF, HEAVY_STRIKE_DEF, BATTLE_TRANCE_DEF,
  RECKLESS_CHARGE_DEF, RAMPART_DEF, THORNS_DEF, BURNING_PACT_DEF,
} from '../data/cards/ironclad';

/**
 * 默认战斗配置——所有节点暂时共用同一套敌人。
 * 未来可通过 MapNode.battleId 查询不同的配置。
 */
const DEFAULT_BATTLE_CONFIG: BattleConfig = {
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

/**
 * 根据节点解析战斗配置。
 *
 * 当前所有战斗节点返回相同的默认配置。
 * 未来可在此函数中根据 node.battleId 返回不同配置：
 *
 * ```ts
 * const configs: Record<string, BattleConfig> = { ... };
 * return configs[node.battleId] ?? DEFAULT_BATTLE_CONFIG;
 * ```
 */
export function resolveBattleConfig(_node: MapNode): BattleConfig {
  return DEFAULT_BATTLE_CONFIG;
}
