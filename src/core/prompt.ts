import type { Character } from '../character/base';
import type { CardInstance } from '../card/instance';

export enum PromptType {
  CHOOSE_FROM_HAND = 'choose_from_hand',
  CHOOSE_FROM_DRAW_PILE = 'choose_from_draw',
  CHOOSE_FROM_DISCARD = 'choose_from_discard',
  CHOOSE_FROM_EXHAUST = 'choose_from_exhaust',
}

export interface PlayerPrompt {
  readonly promptType: PromptType;
  readonly source: Character;
  readonly minChoices: number;
  readonly maxChoices: number;
  readonly message: string;
  readonly filter: ((card: CardInstance) => boolean) | null;
}

export interface ChoiceResult {
  readonly prompt: PlayerPrompt;
  readonly chosenCards: readonly CardInstance[];
}

/** Handler that the UI layer registers to resolve player choices.
 *  May return synchronously (console UI) or asynchronously (Vue UI). */
export type PromptHandler = (
  prompt: PlayerPrompt,
) => ChoiceResult | Promise<ChoiceResult>;
