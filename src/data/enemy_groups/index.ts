/**
 * 敌群 / 敌人池模块入口
 */

export { EnemyGroup, createEnemyGroup, ALL_CHAPTER_1_GROUPS } from './definitions';
export type { EnemyGroupDef } from './definitions';
export { EnemyPool } from './pool';

import { EnemyPool } from './pool';
import { EnemyGroup, ALL_CHAPTER_1_GROUPS, createEnemyGroup } from './definitions';

/** 创建第一章的敌人池（包含 6 个预定义敌群） */
export function createChapter1EnemyPool(): EnemyPool {
  const pool = new EnemyPool();
  const groups: EnemyGroup[] = ALL_CHAPTER_1_GROUPS.map(createEnemyGroup);
  pool.addAll(groups);
  return pool;
}
