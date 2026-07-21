import { CardZone } from '../card/enums';
import type { CardInstance } from '../card/instance';
import { PowerCategory } from '../power/base';
import type { Power, PowerRemoveReason } from '../power/base';
import type { GameContext } from '../core/context';
import type { AnyGameEvent } from '../events';
import { LogCategory, LogImportance } from '../core/log_types';
import { text, name, powerName as pname } from '../core/log_helpers';

export abstract class Character {
  /** Stable identifier (e.g. companionId, enemyId). Empty string if not set. */
  id:          string;
  name:        string;
  hp:          number;
  maxHp:       number;
  block:       number = 0;
  energy:      number = 0;
  maxEnergy:   number = 3;
  powers:      Power[] = [];
  drawPile:    CardInstance[] = [];
  hand:        CardInstance[] = [];
  discardPile: CardInstance[] = [];
  exhaustPile: CardInstance[] = [];
  removedPile: CardInstance[] = [];
  limbo:       CardInstance[] = [];

  constructor(name: string, hp: number, maxHp: number, id: string = '') {
    this.id = id;
    this.name = name;
    this.hp = hp;
    this.maxHp = maxHp;
  }

  get isAlive(): boolean {
    return this.hp > 0;
  }

  getCardsInZone(zone: CardZone): CardInstance[] {
    switch (zone) {
      case CardZone.DRAW_PILE: return this.drawPile;
      case CardZone.HAND: return this.hand;
      case CardZone.DISCARD_PILE: return this.discardPile;
      case CardZone.EXHAUST_PILE: return this.exhaustPile;
      case CardZone.REMOVED: return this.removedPile;
      case CardZone.LIMBO: return this.limbo;
      default:
        throw new Error(`Unsupported zone: ${zone}`);
    }
  }

  /** Return every card owned by this character, regardless of current zone. */
  getAllCards(): CardInstance[] {
    return [
      ...this.drawPile,
      ...this.hand,
      ...this.discardPile,
      ...this.exhaustPile,
      ...this.removedPile,
      ...this.limbo,
    ];
  }

  /** Cards that belong to the run and survive battle cleanup. */
  getPersistentCards(): CardInstance[] {
    return this.getAllCards().filter((card) => !card.battleScoped);
  }

  /** Unified card movement. All card transfers should go through this method. */
  moveCard(card: CardInstance, fromZone: CardZone, toZone: CardZone): void {
    const fromList = this.getCardsInZone(fromZone);
    const idx = fromList.indexOf(card);
    if (idx !== -1) fromList.splice(idx, 1);
    card.zone = toZone;
    const toList = this.getCardsInZone(toZone);
    toList.push(card);
  }

  /** Apply a Power. Same-type powers stack by default. */
  applyPower(power: Power, ctx: GameContext): void {
    const existing = this.getPower(power.powerId);
    if (existing) {
      existing.onStack(ctx, power.amount);
    } else {
      this.powers.push(power);
      power.owner = this;
      power.onApply(ctx);
      const handler = (event: AnyGameEvent) => power.onEvent(ctx, event);
      power.eventHandler = handler;
      ctx.event_bus.subscribeAll(handler);
    }
  }

  /** Remove a Power. Unwires it from the EventBus. */
  removePower(power: Power, ctx: GameContext, reason: PowerRemoveReason): void {
    const idx = this.powers.indexOf(power);
    if (idx !== -1) {
      if (power.owner) {
        ctx.log.entry(
          [name(power.owner.name), text('的'), pname(power.name), text(' 效果结束')],
          LogCategory.POWER,
          LogImportance.HIGH,
        );
      }
      this.powers.splice(idx, 1);
      if (power.eventHandler) {
        ctx.event_bus.unsubscribeAll(power.eventHandler);
        power.eventHandler = null;
      }
      power.onRemove(ctx, reason);
    }
  }

  /** Find a Power by its unique powerId. */
  getPower(powerId: string): Power | null {
    return this.powers.find(p => p.powerId === powerId) ?? null;
  }

  hasPower(powerId: string): boolean {
    return this.getPower(powerId) !== null;
  }

  /** Get all Powers of a specific category. */
  getPowersByCategory(category: PowerCategory): Power[] {
    return this.powers.filter(p => p.category === category);
  }

  /** Get all BUFF-category Powers (card-granted temporary effects). */
  getBuffs(): Power[] {
    return this.getPowersByCategory(PowerCategory.BUFF);
  }

  /**
   * Remove all battle-scoped cards from every zone.
   * Called at battle end to clean up equipment-bound cards,
   * status/curse cards, and other temporary cards that should
   * not persist across battles.
   */
  removeBattleScopedCards(): void {
    const allZones: CardInstance[][] = [
      this.drawPile,
      this.hand,
      this.discardPile,
      this.exhaustPile,
      this.limbo,
      this.removedPile,
    ];
    for (const zone of allZones) {
      for (let i = zone.length - 1; i >= 0; i--) {
        const card = zone[i]!;
        if (card.battleScoped) {
          zone.splice(i, 1);
        }
      }
    }
  }

  onTurnStart(ctx: GameContext): void {
    let retain = false;
    for (const p of [...this.powers]) {
      p.onTurnStart(ctx);
      if (p.shouldRetainBlock(ctx)) {
        retain = true;
        break;
      }
    }

    if (!retain) {
      this.block = 0;
    }
  }

  onTurnEnd(ctx: GameContext): void {
    for (const p of [...this.powers]) {
      p.onTurnEnd(ctx);
    }
  }

  /** Prepare for a new battle: reset block. Subclasses may override. */
  prepareForBattle(): void {
    this.block = 0;
  }

  /** Clean up after a battle ends. Does NOT remove Powers — they persist. */
  cleanupAfterBattle(): void {
    this.block = 0;
  }
}
