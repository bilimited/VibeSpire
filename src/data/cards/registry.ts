import type { CardDefinition } from '../../card/definition';

/**
 * 卡牌颜色 / 职业分类
 */
export enum CardColor {
  IRONCLAD = 'ironclad',
  STATUS = 'status',
  CURSE = 'curse',
  COLORLESS = 'colorless',
}

/**
 * 卡牌注册中心
 *
 * 按 cardId 存储所有 CardDefinition，并记录每张牌所属的颜色 / 角色。
 * 游戏初始化时由各角色牌文件注册卡牌。
 */
export class CardRegistry {
  private cards: Map<string, CardDefinition> = new Map();
  private colors: Map<string, CardColor> = new Map();

  /** 注册一张卡牌定义 */
  register(def: CardDefinition, color: CardColor): void {
    if (this.cards.has(def.cardId)) {
      throw new Error(`Card '${def.cardId}' is already registered`);
    }
    this.cards.set(def.cardId, def);
    this.colors.set(def.cardId, color);
  }

  /** 批量注册 */
  registerAll(defs: CardDefinition[], color: CardColor): void {
    for (const def of defs) {
      this.register(def, color);
    }
  }

  /** 根据 cardId 获取卡牌定义 */
  get(cardId: string): CardDefinition | undefined {
    return this.cards.get(cardId);
  }

  /** 获取某个颜色的所有卡牌定义 */
  getByColor(color: CardColor): CardDefinition[] {
    const result: CardDefinition[] = [];
    for (const [id, c] of this.colors) {
      if (c === color) {
        const def = this.cards.get(id);
        if (def) result.push(def);
      }
    }
    return result;
  }

  /** 获取所有注册的卡牌定义 */
  getAll(): CardDefinition[] {
    return [...this.cards.values()];
  }

  /** 卡牌总数 */
  get size(): number {
    return this.cards.size;
  }
}
