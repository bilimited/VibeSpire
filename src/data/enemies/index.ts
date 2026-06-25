export { EnemyRegistry } from './registry';
export { CULTIST_DEF, SENTRY_DEF, PUPPET_DEF, ALL_ENEMY_DEFS, createEnemy } from './definitions';
export type { EnemyDef } from './definitions';

import { EnemyRegistry } from './registry';
import { ALL_ENEMY_DEFS } from './definitions';

/** 创建并初始化一个包含所有已实现敌人的注册中心 */
export function createEnemyRegistry(): EnemyRegistry {
  const registry = new EnemyRegistry();
  registry.registerAll(ALL_ENEMY_DEFS);
  return registry;
}
