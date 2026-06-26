export { EncounterRegistry } from './registry';
export {
  ConditionType,
  OutcomeType,
  MYSTERIOUS_ALTAR,
  WANDERING_MERCHANT,
  ANCIENT_FOUNTAIN,
  ALL_ENCOUNTER_DEFS,
} from './definitions';
export type {
  EncounterDef,
  EncounterStage,
  EncounterChoice,
  EncounterCondition,
  EncounterOutcome,
} from './definitions';

import { EncounterRegistry } from './registry';
import { ALL_ENCOUNTER_DEFS } from './definitions';

export function createEncounterRegistry(): EncounterRegistry {
  const registry = new EncounterRegistry();
  registry.registerAll(ALL_ENCOUNTER_DEFS);
  return registry;
}
