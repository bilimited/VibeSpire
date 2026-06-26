import type { Character } from '../character/base';
import type { CardInstance } from '../card/instance';
import type { ItemInstance } from '../items/instance';

export enum PromptType {
  CHOOSE_FROM_HAND = 'choose_from_hand',
  CHOOSE_FROM_DRAW_PILE = 'choose_from_draw',
  CHOOSE_FROM_DISCARD = 'choose_from_discard',
  CHOOSE_FROM_EXHAUST = 'choose_from_exhaust',
  /** Simple "click to continue" prompt — pauses execution between enemy turns. */
  CONTINUE = 'continue',
  /** Choose items from inventory (for using consumables in battle). */
  CHOOSE_FROM_INVENTORY = 'choose_from_inventory',
}

export interface PlayerPrompt {
  readonly promptType: PromptType;
  readonly source: Character;
  readonly minChoices: number;
  readonly maxChoices: number;
  readonly message: string;
  readonly filter: ((card: CardInstance) => boolean) | null;
  /** Items available for selection (only set when promptType === CHOOSE_FROM_INVENTORY) */
  readonly availableItems?: readonly ItemInstance[];
  /** Item filter predicate (only set when promptType === CHOOSE_FROM_INVENTORY) */
  readonly itemFilter?: ((item: ItemInstance) => boolean) | null;
}

/** Factory for a simple "click to continue" prompt between enemy turns. */
export function createContinuePrompt(source: Character, label?: string): PlayerPrompt {
  return {
    promptType: PromptType.CONTINUE,
    source,
    minChoices: 0,
    maxChoices: 0,
    message: label ?? '继续',
    filter: null,
  };
}

export interface ChoiceResult {
  readonly prompt: PlayerPrompt;
  readonly chosenCards: readonly CardInstance[];
  /** Chosen items (only set when promptType === CHOOSE_FROM_INVENTORY) */
  readonly chosenItems?: readonly ItemInstance[];
}

/** Handler that the UI layer registers to resolve player choices.
 *  May return synchronously (console UI) or asynchronously (Vue UI). */
export type PromptHandler = (
  prompt: PlayerPrompt,
) => ChoiceResult | Promise<ChoiceResult>;
