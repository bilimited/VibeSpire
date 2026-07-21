import { BattleEngine } from '../battle/engine';
import { BattleFactory } from '../battle/factory';
import type { GameContext } from '../core/context';
import {
  createChapter1EnemyPool,
  createCompanionRegistry,
  createEncounterRegistry,
  createEnemyRegistry,
  createItemRegistry,
} from '../data';
import { createCardRegistry } from '../data/cards';
import type { CardRegistry } from '../data/cards/registry';
import type { EncounterRegistry } from '../data/encounters';
import type { EnemyPool } from '../data/enemy_groups';
import type { ItemRegistry } from '../data/items';
import { AddItemAction, EquipItemAction } from '../items/actions';
import { createDefaultMap } from '../map/defaults';
import type { GameMap } from '../map/types';

export interface RunRuntime {
  context: GameContext;
  engine: BattleEngine;
  battleFactory: BattleFactory;
  cardRegistry: CardRegistry;
  itemRegistry: ItemRegistry;
  encounterRegistry: EncounterRegistry;
  chapterPools: Map<string, EnemyPool>;
  gameMap: GameMap;
}

/** Build the registries and persistent runtime objects for a new default run. */
export function createDefaultRun(): RunRuntime {
  const cardRegistry = createCardRegistry();
  const enemyRegistry = createEnemyRegistry();
  const companionRegistry = createCompanionRegistry();
  const itemRegistry = createItemRegistry();
  const encounterRegistry = createEncounterRegistry();
  const battleFactory = new BattleFactory(enemyRegistry, companionRegistry, cardRegistry);

  const initialCardIds = [
    'strike', 'strike', 'strike', 'strike',
    'defend', 'defend', 'defend', 'defend',
  ];
  const deck = initialCardIds.map((cardId) => {
    const definition = cardRegistry.get(cardId);
    if (!definition) throw new Error(`Initial card '${cardId}' is not registered`);
    return definition;
  });

  const context = battleFactory.createRunContext({
    playerName: '铁甲战士',
    playerHp: 72,
    playerMaxHp: 72,
    gold: 99,
    deck,
    companionIds: ['war_wolf'],
  });
  grantInitialItems(context, itemRegistry);

  return {
    context,
    engine: new BattleEngine(context),
    battleFactory,
    cardRegistry,
    itemRegistry,
    encounterRegistry,
    chapterPools: new Map([['chapter_1', createChapter1EnemyPool()]]),
    gameMap: createDefaultMap(),
  };
}

function grantInitialItems(ctx: GameContext, itemRegistry: ItemRegistry): void {
  const grant = (itemId: string, equip: boolean = false): void => {
    const item = itemRegistry.createInstance(itemId);
    if (!item) throw new Error(`Initial item '${itemId}' is not registered`);

    ctx.action_queue.push(new AddItemAction(ctx.player, item));
    ctx.action_queue.runAll(ctx);

    if (equip) {
      ctx.action_queue.push(new EquipItemAction(ctx.player, item.uid));
      ctx.action_queue.runAll(ctx);
    }
  };

  grant('iron_sword', true);
  grant('leather_armor', true);
  grant('health_potion');
  grant('health_potion');
  grant('block_potion');
}
