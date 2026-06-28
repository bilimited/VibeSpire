import { CardZone } from './enums';
import type { CardDefinition } from './definition';
import type { CardEffect } from './effect';
import type { CardComponent } from './component';
import type { Character } from '../character/base';
import type { GameContext } from '../core/context';

export class CardInstance {
  definition: CardDefinition;
  owner: Character | null = null;
  zone: CardZone = CardZone.DRAW_PILE;
  tempCostModifier: number = 0;
  permanentCostModifier: number = 0;
  effects: CardEffect[];
  components: CardComponent[];
  counters: Record<string, number>;

  /**
   * If true, this card is removed from all zones at battle end
   * instead of being collected back to the draw pile for the next battle.
   *
   * Set true for equipment-bound cards (re-added each battle),
   * status/curse cards generated in combat, and any other temporary
   * cards that should not persist across battles.
   */
  battleScoped: boolean = false;

  constructor(definition: CardDefinition) {
    this.definition = definition;
    this.effects = definition.createEffects();
    this.components = definition.createComponents();
    this.counters = {};

  }


  get currentCost(): number {
    return Math.max(
      0,
      this.definition.baseCost + this.tempCostModifier + this.permanentCostModifier,
    );
  }

  get name(): string {
    return this.definition.name;
  }

  resetTurnModifiers(): void {
    this.tempCostModifier = 0;
  }
}
