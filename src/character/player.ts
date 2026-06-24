import { Character } from './base';
import type { GameContext } from '../core/context';

export class Player extends Character {
  energy: number = 3;
  maxEnergy: number = 3;

  constructor(name: string, hp: number, maxHp: number) {
    super(name, hp, maxHp);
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
