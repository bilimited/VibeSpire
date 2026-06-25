/**
 * EnemyPool —— 敌人池，包含若干个敌群。
 *
 * 每个章节（大关）拥有一个 EnemyPool。
 * 遇敌时根据节点等级范围从池中筛选匹配的敌群。
 */

import type { Random } from '../../core/random';
import { EnemyGroup } from './definitions';

export class EnemyPool {
  private groups: Map<string, EnemyGroup> = new Map();

  /** 注册单个敌群。重复 id 会抛错。 */
  add(group: EnemyGroup): void {
    if (this.groups.has(group.id)) {
      throw new Error(`EnemyGroup '${group.id}' is already in the pool`);
    }
    this.groups.set(group.id, group);
  }

  /** 批量注册敌群 */
  addAll(groups: EnemyGroup[]): void {
    for (const g of groups) {
      this.add(g);
    }
  }

  /** 按 id 查找特定敌群 */
  get(id: string): EnemyGroup | undefined {
    return this.groups.get(id);
  }

  /** 返回所有等级在 [minLevel, maxLevel] 之间的敌群 */
  filterByLevel(minLevel: number, maxLevel: number): EnemyGroup[] {
    const result: EnemyGroup[] = [];
    for (const group of this.groups.values()) {
      if (group.level >= minLevel && group.level <= maxLevel) {
        result.push(group);
      }
    }
    return result;
  }

  /** 在指定等级范围内随机挑选一个敌群。无匹配时返回 undefined。 */
  pickRandomByLevel(random: Random, minLevel: number, maxLevel: number): EnemyGroup | undefined {
    const candidates = this.filterByLevel(minLevel, maxLevel);
    if (candidates.length === 0) return undefined;
    return random.pick(candidates);
  }

  /** 池中敌群总数 */
  get size(): number {
    return this.groups.size;
  }
}
