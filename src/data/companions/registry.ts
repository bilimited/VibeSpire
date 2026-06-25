import { Companion } from '../../character/companion';
import type { CompanionDef } from './definitions';
import { createCompanion } from './definitions';

/**
 * 随从注册中心
 *
 * 按 companionId 存储 CompanionDef，通过 create() 创建新的 Companion 实例。
 */
export class CompanionRegistry {
  private defs: Map<string, CompanionDef> = new Map();

  /** 注册一个随从定义 */
  register(def: CompanionDef): void {
    if (this.defs.has(def.companionId)) {
      throw new Error(`Companion '${def.companionId}' is already registered`);
    }
    this.defs.set(def.companionId, def);
  }

  /** 批量注册 */
  registerAll(defs: CompanionDef[]): void {
    for (const def of defs) {
      this.register(def);
    }
  }

  /** 获取随从定义 */
  get(companionId: string): CompanionDef | undefined {
    return this.defs.get(companionId);
  }

  /** 根据 companionId 创建一个新的 Companion 实例 */
  create(companionId: string): Companion | undefined {
    const def = this.defs.get(companionId);
    if (!def) return undefined;
    return createCompanion(def);
  }

  /** 获取所有已注册的 companionId */
  getIds(): string[] {
    return [...this.defs.keys()];
  }

  /** 所有已注册的定义 */
  getAllDefs(): CompanionDef[] {
    return [...this.defs.values()];
  }

  /** 注册总数 */
  get size(): number {
    return this.defs.size;
  }
}
