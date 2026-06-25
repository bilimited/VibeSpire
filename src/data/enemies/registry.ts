import { Enemy } from '../../character/enemy';
import type { EnemyDef } from './definitions';
import { createEnemy } from './definitions';

/**
 * 敌人注册中心
 *
 * 按 enemyId 存储 EnemyDef，通过 create() 创建新的 Enemy 实例。
 */
export class EnemyRegistry {
  private defs: Map<string, EnemyDef> = new Map();

  /** 注册一个敌人定义 */
  register(def: EnemyDef): void {
    if (this.defs.has(def.enemyId)) {
      throw new Error(`Enemy '${def.enemyId}' is already registered`);
    }
    this.defs.set(def.enemyId, def);
  }

  /** 批量注册 */
  registerAll(defs: EnemyDef[]): void {
    for (const def of defs) {
      this.register(def);
    }
  }

  /** 获取敌人定义 */
  get(enemyId: string): EnemyDef | undefined {
    return this.defs.get(enemyId);
  }

  /** 根据 enemyId 创建一个新的 Enemy 实例 */
  create(enemyId: string): Enemy | undefined {
    const def = this.defs.get(enemyId);
    if (!def) return undefined;
    return createEnemy(def);
  }

  /** 获取所有已注册的 enemyId */
  getIds(): string[] {
    return [...this.defs.keys()];
  }

  /** 所有已注册的定义 */
  getAllDefs(): EnemyDef[] {
    return [...this.defs.values()];
  }

  /** 注册总数 */
  get size(): number {
    return this.defs.size;
  }
}
