import type { Character } from '../../character/base';

export interface CharacterVisualState {
  readonly hp: number;
  readonly maxHp: number;
  readonly block: number;
  readonly alive: boolean;
}

export function snapshotCharacter(character: Character): CharacterVisualState {
  return {
    hp: character.hp,
    maxHp: character.maxHp,
    block: character.block,
    alive: character.isAlive,
  };
}
