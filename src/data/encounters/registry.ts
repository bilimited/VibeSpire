import type { EncounterDef } from './definitions';

export class EncounterRegistry {
  private defs: Map<string, EncounterDef> = new Map();

  register(def: EncounterDef): void {
    if (this.defs.has(def.encounterId)) {
      throw new Error(`Encounter '${def.encounterId}' is already registered`);
    }
    this.defs.set(def.encounterId, def);
  }

  registerAll(defs: EncounterDef[]): void {
    for (const def of defs) {
      this.register(def);
    }
  }

  get(encounterId: string): EncounterDef | undefined {
    return this.defs.get(encounterId);
  }

  getIds(): string[] {
    return [...this.defs.keys()];
  }

  getAllDefs(): EncounterDef[] {
    return [...this.defs.values()];
  }
}
