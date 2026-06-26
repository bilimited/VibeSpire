import { Character } from './base';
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

    // let retain = false;
    // for (const p of this.powers) {
    //   if (p.shouldRetainBlock(ctx)) {
    //     retain = true;
    //     break;
    //   }
    // }
    // if (!retain) {
    //   this.block = 0;
    // }
  }
}
