import type { CardDefinition } from '../card/definition';
import type { CardRegistry } from '../data/cards/registry';

// ═══════════════════════════════════════════════════════════════
// 玩家角色
// ═══════════════════════════════════════════════════════════════

export enum PlayerCharacter {
  IRONCLAD = 'ironclad',
}

// ═══════════════════════════════════════════════════════════════
// RunState
// ═══════════════════════════════════════════════════════════════

/**
 * 跨战斗的全局运行状态。
 *
 * 保存所有在一次"爬塔"过程中需要跨战斗保留的数据：
 * - 牌组（cardId 列表，带升级标记）
 * - 金币
 * - 生命值
 * - 角色
 */
export class RunState {
  readonly character: PlayerCharacter;
  deck: DeckEntry[];
  gold: number;
  currentHp: number;
  maxHp: number;

  constructor(params: {
    character: PlayerCharacter;
    deck: DeckEntry[];
    gold?: number;
    currentHp: number;
    maxHp: number;
  }) {
    this.character = params.character;
    this.deck = [...params.deck];
    this.gold = params.gold ?? 99;
    this.currentHp = params.currentHp;
    this.maxHp = params.maxHp;
  }

  // ── 便捷方法 ──

  /** 根据 CardRegistry 展开 DeckEntry 为 CardDefinition 列表 */
  getDeckDefinitions(registry: CardRegistry): CardDefinition[] {
    return this.deck.map((entry) => {
      const def = registry.get(entry.cardId);
      if (!def) {
        throw new Error(
          `Card '${entry.cardId}' not found in registry. ` +
          `Make sure all relevant cards are registered before calling getDeckDefinitions().`,
        );
      }
      return def;
    });
  }

  /** 牌组中的卡片数量 */
  get deckSize(): number {
    return this.deck.length;
  }

  /** 是否仍然存活 */
  get isAlive(): boolean {
    return this.currentHp > 0;
  }

  /** 恢复全部生命 */
  healToFull(): void {
    this.currentHp = this.maxHp;
  }

  /** 治疗指定点数 */
  heal(amount: number): void {
    this.currentHp = Math.min(this.currentHp + amount, this.maxHp);
  }

  /** 扣除生命 */
  takeDamage(amount: number): void {
    this.currentHp = Math.max(this.currentHp - amount, 0);
  }

  /** 增加最大生命 */
  increaseMaxHp(amount: number): void {
    this.maxHp += amount;
    this.currentHp += amount;
  }

  /** 减少最大生命 */
  decreaseMaxHp(amount: number): void {
    this.maxHp = Math.max(this.maxHp - amount, 1);
    if (this.currentHp > this.maxHp) {
      this.currentHp = this.maxHp;
    }
  }

  /** 添加/减少金币 */
  modifyGold(delta: number): void {
    this.gold = Math.max(this.gold + delta, 0);
  }

  /** 添加一张卡到牌组 */
  addCard(cardId: string, upgraded: boolean = false): void {
    this.deck.push({ cardId, upgraded });
  }

  /** 从牌组移除一张卡 */
  removeCard(cardId: string, upgraded: boolean = false): boolean {
    const idx = this.deck.findIndex(
      (e) => e.cardId === cardId && e.upgraded === upgraded,
    );
    if (idx === -1) return false;
    this.deck.splice(idx, 1);
    return true;
  }

  /** 升级牌组中某张未升级的卡 */
  upgradeCard(cardId: string): boolean {
    const entry = this.deck.find((e) => e.cardId === cardId && !e.upgraded);
    if (!entry) return false;
    entry.upgraded = true;
    return true;
  }

  /** 浅拷贝 */
  clone(): RunState {
    return new RunState({
      character: this.character,
      deck: [...this.deck],
      gold: this.gold,
      currentHp: this.currentHp,
      maxHp: this.maxHp,
    });
  }
}

// ═══════════════════════════════════════════════════════════════
// DeckEntry
// ═══════════════════════════════════════════════════════════════

/** 牌组中单张卡的条目--仅存储 cardId + 升级标记 */
export interface DeckEntry {
  cardId: string;
  upgraded: boolean;
}
