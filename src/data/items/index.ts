/**
 * 物品数据层入口
 *
 * 创建并返回预填充的物品注册中心。
 */

import { ItemRegistry } from '../../items/registry';
import { ALL_ITEMS } from './definitions';

export { ItemRegistry } from '../../items/registry';
export { ALL_ITEMS } from './definitions';

/** 创建预注册了所有内置物品的 ItemRegistry */
export function createItemRegistry(): ItemRegistry {
  const registry = new ItemRegistry();
  registry.registerAll(ALL_ITEMS);
  return registry;
}
