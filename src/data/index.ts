/**
 * 游戏数据入口 — 卡牌 & Power 定义 + 注册中心
 *
 * 用法：
 *   import { createCardRegistry, createPowerRegistry } from './data';
 */

// ── 卡牌 ──
export {
  CardColor,
  CardRegistry,
  createCardRegistry,
  ImmolateEffect,
  FiendFireEffect,
  STRIKE_DEF,
  DEFEND_DEF,
  BASH_DEF,
  BURN_DEF,
} from './cards/index';

// ── Power ──
export {
  PowerRegistry,
  createPowerRegistry,
  StrengthPower,
  VulnerablePower,
  DexterityPower,
  CannotDrawPower,
  ThornsPower,
  BarricadePower,
  FeelNoPainPower,
} from './powers/index';

// ── 敌人 / 随从 ──
export {
  EnemyRegistry,
  createEnemyRegistry,
  CULTIST_DEF,
  SENTRY_DEF,
  PUPPET_DEF,
} from './enemies/index';
export type { EnemyDef } from './enemies/index';

export {
  CompanionRegistry,
  createCompanionRegistry,
  WAR_WOLF_DEF,
} from './companions/index';
export type { CompanionDef } from './companions/index';

// ── 敌群 / 敌人池 ──
export {
  EnemyGroup,
  EnemyPool,
  createEnemyGroup,
  createChapter1EnemyPool,
  ALL_CHAPTER_1_GROUPS,
} from './enemy_groups/index';
export type { EnemyGroupDef } from './enemy_groups/index';

// ── 物品 ──
export { ItemRegistry, createItemRegistry, ALL_ITEMS } from './items/index';

// ── 遭遇 ──
export { EncounterRegistry, createEncounterRegistry } from './encounters/index';
export { ConditionType, OutcomeType } from './encounters/index';
export type {
  EncounterDef,
  EncounterStage,
  EncounterChoice,
  EncounterCondition,
  EncounterOutcome,
} from './encounters/index';
