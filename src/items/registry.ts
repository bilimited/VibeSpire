/**
 * 物品注册中心
 *
 * 按 itemId 存储 ItemDefinition 模板。遵循 CardRegistry / PowerRegistry 的模式。
 * 支持运行时按 itemId 查表创建 ItemInstance。
 */

import type { ItemDefinition } from './definitions';
import { ItemCategory } from './definitions';
import { ItemInstance, EquippableItemInstance } from './instance';

export class ItemRegistry {
  private defs: Map<string, ItemDefinition> = new Map();

  /** 注册一个物品定义 */
  register(def: ItemDefinition): void {
    if (this.defs.has(def.itemId)) {
      throw new Error(`Item '${def.itemId}' is already registered`);
    }
    this.defs.set(def.itemId, def);
  }

  /** 批量注册 */
  registerAll(defs: ItemDefinition[]): void {
    for (const def of defs) {
      this.register(def);
    }
  }

  /** 根据 itemId 获取物品定义 */
  get(itemId: string): ItemDefinition | undefined {
    return this.defs.get(itemId);
  }

  /** 根据 itemId 创建 ItemInstance（含 uid） */
  createInstance(itemId: string, uid?: string): ItemInstance | null {
    const def = this.defs.get(itemId);
    if (!def) return null;

    if (def.isEquippable) {
      return new EquippableItemInstance(def, uid);
    }
    return new ItemInstance(def, uid);
  }

  /** 根据品类筛选所有物品定义 */
  getByCategory(category: ItemCategory): ItemDefinition[] {
    const result: ItemDefinition[] = [];
    for (const def of this.defs.values()) {
      if (def.category === category) result.push(def);
    }
    return result;
  }

  /** 获取所有已注册的物品定义 */
  getAll(): ItemDefinition[] {
    return [...this.defs.values()];
  }

  /** 检查 itemId 是否已注册 */
  has(itemId: string): boolean {
    return this.defs.has(itemId);
  }

  /** 注册总数 */
  get size(): number {
    return this.defs.size;
  }
}
