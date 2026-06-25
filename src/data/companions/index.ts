export { CompanionRegistry } from './registry';
export { WAR_WOLF_DEF, ALL_COMPANION_DEFS, createCompanion } from './definitions';
export type { CompanionDef } from './definitions';

import { CompanionRegistry } from './registry';
import { ALL_COMPANION_DEFS } from './definitions';

/** 创建并初始化一个包含所有已实现随从的注册中心 */
export function createCompanionRegistry(): CompanionRegistry {
  const registry = new CompanionRegistry();
  registry.registerAll(ALL_COMPANION_DEFS);
  return registry;
}
