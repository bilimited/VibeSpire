import { Character } from './base';
import { CardZone } from '../card/enums';
import type { GameContext } from '../core/context';
import { createEmptyInventory } from '../items/inventory_slots';
import type { InventorySlots } from '../items/inventory_slots';

export class Player extends Character {
  energy: number = 3;
  maxEnergy: number = 3;

  /** 物品栏与装备栏 */
  inventory: InventorySlots = createEmptyInventory();

  constructor(name: string, hp: number, maxHp: number, id?: string) {
    super(name, hp, maxHp, id);
  }

  /** Start of player turn: refill energy, trigger powers, reset block (unless Barricade). */
  startTurn(ctx: GameContext): void {
    this.energy = this.maxEnergy;
    this.onTurnStart(ctx);
  }

  /** Prepare for a new battle: reset block, refill energy, collect all cards back to draw pile. */
  prepareForBattle(): void {
    super.prepareForBattle();
    this.energy = this.maxEnergy;
    this.collectAllCardsToDrawPile();
  }

  /** Collect all cards from every zone back into the draw pile. */
  collectAllCardsToDrawPile(): void {
    const allZones = [
      this.hand,
      this.discardPile,
      this.exhaustPile,
      this.limbo,
      this.removedPile,
    ];
    for (const zone of allZones) {
      while (zone.length > 0) {
        const card = zone.pop()!;
        card.zone = CardZone.DRAW_PILE;
        this.drawPile.push(card);
      }
    }
  }
}
