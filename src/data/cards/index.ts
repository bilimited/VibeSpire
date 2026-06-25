/**
 * 卡牌系统入口
 *
 * 用法：
 *   import { createCardRegistry } from './cards';
 *   const registry = createCardRegistry();
 *   const strikeDef = registry.get('strike');
 */

export { CardColor, CardRegistry } from './registry';
export { registerIroncladCards, IRONCLAD_DEFS } from './ironclad';
export { registerStatusColorlessCards, STATUS_COLORLESS_DEFS } from './status_colorless';
export { ImmolateEffect, FiendFireEffect } from './effects';

// 重新导出常用卡牌定义
export { STRIKE_DEF, DEFEND_DEF, BASH_DEF } from './ironclad';
export { BURN_DEF } from './status_colorless';

import { CardRegistry } from './registry';
import { registerIroncladCards } from './ironclad';
import { registerStatusColorlessCards } from './status_colorless';

/** 创建并初始化一个包含所有已实现卡牌的注册中心 */
export function createCardRegistry(): CardRegistry {
  const registry = new CardRegistry();
  registerStatusColorlessCards(registry);
  registerIroncladCards(registry);
  return registry;
}
