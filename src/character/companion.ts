import { Enemy } from './enemy';

/**
 * A companion is an allied unit that acts automatically each turn.
 * It reuses the full IntentPattern system from Enemy:
 * - Has cyclic intents with descriptions
 * - takeTurn() advances the intent and pushes actions to the queue
 * - No manual control required
 *
 * Targeting difference vs Enemy is handled entirely by the
 * ActionResolver in its intent definitions — companions use
 * resolvers that pick random enemies instead of player targets.
 */
export class Companion extends Enemy {
  constructor(name: string, hp: number, maxHp: number, id?: string) {
    super(name, hp, maxHp, undefined, id);
  }
}
