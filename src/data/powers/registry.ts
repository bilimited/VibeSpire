import type { Power } from '../../power/base';

/**
 * Power 注册中心
 *
 * 按 powerId 存储 Power 构造函数工厂，支持运行时按名称创建实例。
 */
export class PowerRegistry {
  private factories: Map<string, (...args: any[]) => Power> = new Map();

  /** 注册一个 Power 工厂函数 */
  register(powerId: string, factory: (...args: any[]) => Power): void {
    if (this.factories.has(powerId)) {
      throw new Error(`Power '${powerId}' is already registered`);
    }
    this.factories.set(powerId, factory);
  }

  /** 根据 powerId 创建 Power 实例（返回新对象，可安全修改） */
  create(powerId: string, ...args: any[]): Power | undefined {
    const factory = this.factories.get(powerId);
    if (!factory) return undefined;
    return factory(...args);
  }

  /** 检查某个 powerId 是否已注册 */
  has(powerId: string): boolean {
    return this.factories.has(powerId);
  }

  /** 获取所有已注册的 powerId */
  getIds(): string[] {
    return [...this.factories.keys()];
  }

  /** 注册总数 */
  get size(): number {
    return this.factories.size;
  }
}
