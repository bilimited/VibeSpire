import { Character } from './base';
import type { CardInstance } from '../card/instance';
import { CardZone } from '../card/enums';
import type { GameContext } from '../core/context';
import { createEmptyInventory } from '../items/inventory_slots';
import type { InventorySlots } from '../items/inventory_slots';

export class Player extends Character {
  energy: number = 3;
  maxEnergy: number = 3;

  /** 物品栏与装备栏 */
  inventory: InventorySlots = createEmptyInventory();

  /** Run-persistent cards. These instances never enter battle card zones. */
  deck: CardInstance[] = [];

  constructor(name: string, hp: number, maxHp: number, id?: string) {
    super(name, hp, maxHp, id);
  }

  /** Start of player turn: refill energy, trigger powers, reset block (unless Barricade). */
  startTurn(ctx: GameContext): void {
    this.energy = this.maxEnergy;
    this.onTurnStart(ctx);
  }

  /** Prepare player resources for a new battle. */
  prepareForBattle(): void {
    super.prepareForBattle();
    this.energy = this.maxEnergy;
  }

  addCardToDeck(card: CardInstance): void {
    card.owner = this;
    card.zone = CardZone.DECK;
    this.deck.push(card);
  }

  removeCardFromDeck(card: CardInstance): boolean {
    const index = this.deck.indexOf(card);
    if (index === -1) return false;
    this.deck.splice(index, 1);
    card.owner = null;
    return true;
  }

  createBattleDeck(): CardInstance[] {
    return this.deck.map((card) => card.createBattleCopy());
  }
}
