import type { Container } from 'pixi.js';
import { CommandInterpreter, gameCommandHandlers } from '../core/command';
import type { CommandContext } from '../core/command';
import type { GameContext } from '../core/context';
import { ConditionType, OutcomeType } from '../data';
import type {
  EncounterChoice,
  EncounterOutcome,
  EncounterRegistry,
} from '../data';
import type { CardRegistry } from '../data/cards/registry';
import type { ItemRegistry } from '../data/items';
import { EncounterScene } from '../ui/EncounterScene';

export type EncounterRunResult =
  | { kind: 'complete' }
  | { kind: 'battle'; enemyIds: string[]; battleName: string };

/** Executes encounter stages and returns the next application-level route. */
export class EncounterRunner {
  private readonly interpreter: CommandInterpreter<EncounterOutcome, CommandContext>;
  private activeScene: EncounterScene | null = null;

  constructor(
    private readonly stage: Container,
    private readonly ctx: GameContext,
    private readonly registry: EncounterRegistry,
    cardRegistry: CardRegistry,
    itemRegistry: ItemRegistry,
  ) {
    this.interpreter = new CommandInterpreter<EncounterOutcome, CommandContext>(gameCommandHandlers);
    this.commandContext = { ctx, cardRegistry, itemRegistry };
  }

  private readonly commandContext: CommandContext;

  get isActive(): boolean {
    return this.activeScene !== null;
  }

  async run(encounterId: string): Promise<EncounterRunResult> {
    if (this.isActive) throw new Error('An encounter is already active');

    const encounter = this.registry.get(encounterId);
    if (!encounter) {
      console.warn(`[VibeSpire] Encounter '${encounterId}' not found, skipping`);
      return { kind: 'complete' };
    }

    const scene = new EncounterScene();
    this.activeScene = scene;
    this.stage.addChild(scene.container);

    try {
      let currentStageId: string | null = encounter.startStageId;
      while (currentStageId) {
        const stage = encounter.stages.get(currentStageId);
        if (!stage) {
          console.warn(`[VibeSpire] Encounter stage '${currentStageId}' not found, ending`);
          return { kind: 'complete' };
        }

        const choices = this.filterChoices(stage.choices);
        if (choices.length === 0) return { kind: 'complete' };

        const chosenId = await scene.showStage(stage, choices, this.ctx.gold);
        const chosen = choices.find((choice) => choice.id === chosenId);
        if (!chosen) return { kind: 'complete' };

        const result = this.interpreter.run(chosen.outcomes, this.commandContext);
        if (result.signal === 'jump') {
          currentStageId = result.stoppedBy?.targetStageId ?? null;
          continue;
        }
        if (result.signal === 'exit' && result.stoppedBy?.type === OutcomeType.ENTER_BATTLE) {
          return {
            kind: 'battle',
            enemyIds: [...(result.stoppedBy.enemyIds ?? [])],
            battleName: result.stoppedBy.battleName ?? '未知的战斗',
          };
        }
        return { kind: 'complete' };
      }
      return { kind: 'complete' };
    } finally {
      scene.destroy();
      this.activeScene = null;
    }
  }

  private filterChoices(choices: readonly EncounterChoice[]): EncounterChoice[] {
    return choices.filter((choice) => {
      const condition = choice.condition;
      if (!condition || condition.type === ConditionType.ALWAYS) return true;

      switch (condition.type) {
        case ConditionType.HP_ABOVE:
          return this.ctx.player.hp > (condition.value ?? 0);
        case ConditionType.HP_BELOW:
          return this.ctx.player.hp < (condition.value ?? 0);
        case ConditionType.GOLD_ABOVE:
          return this.ctx.gold >= (condition.value ?? 0);
        case ConditionType.HAS_CARD:
          return this.ctx.player.getPersistentCards().some(
            (card) => card.definition.cardId === condition.cardId,
          );
        case ConditionType.HAS_ITEM:
          return this.hasItem(condition.itemId ?? '');
        default:
          return true;
      }
    });
  }

  private hasItem(itemId: string): boolean {
    const inv = this.ctx.player.inventory;
    return [
      inv.weapon,
      inv.equipment,
      inv.accessories[0],
      inv.accessories[1],
      ...inv.items,
    ].some((item) => item?.definition.itemId === itemId);
  }
}
