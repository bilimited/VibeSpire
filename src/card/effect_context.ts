import type { GameContext } from '../core/context';
import type { CardInstance } from './instance';
import type { Character } from '../character/base';

/** Context passed to CardEffect.execute(). Lives in its own file to avoid circular deps. */
export interface EffectContext {
  ctx: GameContext;
  card?: CardInstance;
  source: Character;
  target: Character | Character[] | null;
}

export type ConditionFn = (ec: EffectContext) => boolean;

/** Normalize EffectContext.target into a plain Character[] for iteration. */
export function resolveTargets(target: Character | Character[] | null): Character[] {
  if (Array.isArray(target)) return target;
  if (target) return [target];
  return [];
}
