import { CardType, TargetType } from './enums';
import type { CardEffect } from './effect';
import { CardComponent } from './component';

export class CardDefinition {
  readonly cardId: string;
  readonly name: string;
  readonly baseCost: number;
  readonly cardType: CardType;
  readonly targetType: TargetType;
  readonly description: string;
  readonly effects: readonly CardEffect[];
  readonly components: readonly CardComponent[];
  readonly costX: boolean;
  readonly playable: boolean;

  readonly exhaust: boolean;
  readonly ethereal: boolean;
  readonly retain: boolean;
  readonly innate: boolean;

  constructor(params: {
    cardId: string;
    name: string;
    baseCost: number;
    cardType: CardType;
    targetType: TargetType;
    description?: string;
    effects?: readonly CardEffect[];
    components?: readonly CardComponent[];
    costX?: boolean;
    playable?: boolean;
    exhaust?: boolean;
    ethereal?: boolean;
    retain?: boolean;
    innate?: boolean;
  }) {
    this.cardId = params.cardId;
    this.name = params.name;
    this.baseCost = params.baseCost;
    this.cardType = params.cardType;
    this.targetType = params.targetType;
    this.description = params.description ?? '';
    this.effects = params.effects ?? [];
    this.costX = params.costX ?? false;
    this.playable = params.playable ?? true;
    this.components = params.components ?? [];
    this.exhaust = params.exhaust ?? false;
    this.ethereal = params.ethereal ?? false;
    this.retain = params.retain ?? false;
    this.innate = params.innate ?? false;
  }

  createEffects(): CardEffect[] {
    return this.effects.map(effect => effect.clone());
  }

  createComponents(): CardComponent[] {
    return this.components.map(c => c.clone());
  }
}
