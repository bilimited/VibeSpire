import { MapScene } from '../ui/MapScene';
import type { MapInventoryCallbacks } from '../ui/MapScene';
import { BattleScene } from '../ui/BattleScene';
import { EncounterScene } from '../ui/EncounterScene';
import { EventBridge } from '../ui/EventBridge';

import { BattleFactory } from '../battle/factory';
import type { RunInitConfig, BattleEncounterConfig } from '../battle/factory';

import { createCardRegistry } from '../data/cards';
import { createEnemyRegistry, createCompanionRegistry, createChapter1EnemyPool, createEncounterRegistry, createItemRegistry } from '../data/index';
import type { EnemyPool, EncounterRegistry, EncounterOutcome, EncounterChoice } from '../data/index';
import { ConditionType, OutcomeType } from '../data/index';
import type { ItemRegistry } from '../data/items';
import { CommandInterpreter, gameCommandHandlers } from '../core/command';
import type { CommandContext } from '../core/command';

import { createDefaultMap } from '../map/defaults';
import { MapNodeType } from '../map/types';
import type { GameMap, MapNode } from '../map/types';

import { Random } from '../core/random';
import type { CardRegistry } from '../data/cards/registry';
import { SlotType } from '../items/definitions';
import { AddItemAction, UseItemAction, EquipItemAction, UnequipItemAction } from '../items/actions';

import type { PixiApp } from '../ui/PixiApp';
import type { BattleScene as BattleSceneT } from '../ui/BattleScene';
import { BattleEngine } from '../battle/engine';
import type { GameContext } from '../core/context';

/**
 * GameDirector — central orchestrator for the game flow.
 *
 * Owns the high-level lifecycle:
 *   map exploration → battle / encounter → map (repeat)
 *
 * Responsibilities:
 * - Owns persistent GameContext (the runtime source of truth for the run)
 * - Owns persistent BattleEngine (reused across battles)
 * - Owns GameMap (chapter / node graph state)
 * - Owns BattleFactory (creates run context, spawns enemies)
 * - Manages MapScene ↔ BattleScene transitions
 *
 * The Pixi.js UI layer (index.ts) only needs to create a PixiApp
 * and hand it to GameDirector.start().
 */
export class GameDirector {
  private pixiApp: PixiApp;

  // Owned state (all initialized in start())
  private gameMap!: GameMap;
  private cardRegistry!: CardRegistry;
  private itemRegistry!: ItemRegistry;
  private battleFactory!: BattleFactory;
  private chapterPools!: Map<string, EnemyPool>;
  private encounterRegistry!: EncounterRegistry;
  private commandInterpreter!: CommandInterpreter<EncounterOutcome, CommandContext>;

  // Persistent battle state (survives across individual battles)
  private persistentCtx: GameContext | null = null;
  private persistentEngine: BattleEngine | null = null;

  // Scenes
  private mapScene!: MapScene;
  private mapInventoryCallbacks!: MapInventoryCallbacks;
  private activeBattleScene: BattleSceneT | null = null;
  private activeEncounterScene: EncounterScene | null = null;
  private activeEventBridge: EventBridge | null = null;
  private battleEndHandler: ((event: any) => void) | null = null;

  constructor(pixiApp: PixiApp) {
    this.pixiApp = pixiApp;
  }

  /** Bootstrap the game: create state, wire scenes, start ticking. */
  async start(): Promise<void> {
    // ── 1. Create registries ──
    this.cardRegistry = createCardRegistry();
    const enemyRegistry = createEnemyRegistry();
    const companionRegistry = createCompanionRegistry();
    this.itemRegistry = createItemRegistry();
    this.battleFactory = new BattleFactory(enemyRegistry, companionRegistry, this.cardRegistry);
    this.encounterRegistry = createEncounterRegistry();
    this.commandInterpreter = new CommandInterpreter<EncounterOutcome, CommandContext>(gameCommandHandlers);

    // ── 1b. Create chapter enemy pools ──
    this.chapterPools = new Map();
    this.chapterPools.set('chapter_1', createChapter1EnemyPool());

    // ── 2. Create the persistent GameContext (the only runtime state) ──
    const initialCardIds = [
      'strike', 'strike', 'strike', 'strike',
      'defend', 'defend', 'defend', 'defend',
    ];
    const runConfig: RunInitConfig = {
      playerName: '铁甲战士',
      playerHp: 72,
      playerMaxHp: 72,
      gold: 99,
      deck: initialCardIds.map((cardId) => {
        const definition = this.cardRegistry.get(cardId);
        if (!definition) throw new Error(`Initial card '${cardId}' is not registered`);
        return definition;
      }),
      companionIds: ['war_wolf'],
    };
    this.persistentCtx = this.battleFactory.createRunContext(runConfig);
    this.persistentEngine = new BattleEngine(this.persistentCtx);

    // ── 3a. Grant starting equipment directly to the runtime context ──
    this.grantInitialEquipment(this.persistentCtx);

    // ── 4. Create game map ──
    this.gameMap = createDefaultMap();

    // ── 5. Create & mount map scene ──
    this.mapScene = new MapScene();
    this.mapScene.setMap(this.gameMap);
    this.pixiApp.app.stage.addChild(this.mapScene.container);

    // ── 6. Wire map callbacks ──
    this.mapScene.onMoveToNode = (nodeId) => this.handleMoveToNode(nodeId);

    // ── 6b. Wire map inventory ──
    this.wireMapInventory();

    // ── 7. Push party status to map HUD ──
    this.refreshPartyDisplay();

    // ── 8. Tick loop: drive battle scene when active ──
    this.pixiApp.app.ticker.add(() => {
      if (this.activeBattleScene) {
        this.activeBattleScene.update();
      }
    });

    console.log(
      '%c[VibeSpire] %cMap ready — Click nodes to explore, click current ◆ to fight',
      'color: #ffaa00; font-weight: bold',
      'color: #aaa',
    );
  }

  // ═══════════════════════════════════════════════════════════
  // Initial equipment
  // ═══════════════════════════════════════════════════════════

  /** Grant starting equipment and consumables to the runtime context. */
  private grantInitialEquipment(ctx: GameContext): void {
    const grant = (itemId: string, equip: boolean = false): void => {
      const item = this.itemRegistry.createInstance(itemId);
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

  // ═══════════════════════════════════════════════════════════
  // Map inventory
  // ═══════════════════════════════════════════════════════════

  private wireMapInventory(): void {
    this.mapInventoryCallbacks = {
      onEquipItem: (uid) => this.handleMapEquipItem(uid),
      onUnequipItem: (slot) => this.handleMapUnequipItem(slot),
      onUseItem: (uid) => this.useMapItem(uid),
    };
    this.mapScene.setInventoryContext(
      this.persistentCtx!.player.inventory,
      this.mapInventoryCallbacks,
    );
  }

  /**
   * Equip an item from the bag to its matching equipment slot.
   * Uses EquipItemAction on the persistent Player — triggers Power
   * application and publishes item_equipped event.
   */
  private handleMapEquipItem(uid: string): void {
    if (!this.persistentCtx) return;

    // Execute via Action system on persistent Player
    const ctx = this.persistentCtx;
    ctx.action_queue.push(new EquipItemAction(ctx.player, uid));
    ctx.action_queue.runAll(ctx);

    this.refreshMapState();
  }

  /**
   * Unequip an item from a slot back to the bag.
   * Uses UnequipItemAction on the persistent Player — triggers Power
   * removal and publishes item_unequipped event.
   */
  private handleMapUnequipItem(slot: SlotType): void {
    if (!this.persistentCtx) return;

    const ctx = this.persistentCtx;
    ctx.action_queue.push(new UnequipItemAction(ctx.player, slot));
    ctx.action_queue.runAll(ctx);

    this.refreshMapState();
  }

  // ═══════════════════════════════════════════════════════════
  // Map → Battle transition
  // ═══════════════════════════════════════════════════════════

  private enterBattle(nodeId: string): void {
    if (this.activeBattleScene || !this.persistentCtx || !this.persistentEngine) return;

    const chapter = this.gameMap.chapters.get(this.gameMap.currentChapterId);
    if (!chapter) return;

    const node = chapter.nodes.get(nodeId);
    if (!node) return;

    // Resolve enemy IDs from the chapter pool
    const enemyIds = this.resolveEnemyIds(node);

    // Spawn enemies into persistent GameContext
    const encounterConfig: BattleEncounterConfig = { enemyIds };
    this.battleFactory.prepareBattle(this.persistentCtx, encounterConfig);

    // Create BattleScene with persistent context
    const battleScene = new BattleScene();
    battleScene.setContext(this.persistentCtx);
    battleScene.setEngine(this.persistentEngine);

    // Hook battle end → return to map
    this.battleEndHandler = (event: any) => {
      if (event.type === 'battle_ended') {
        setTimeout(() => this.returnToMap(event.result, node, nodeId), 1500);
      }
    };
    this.persistentCtx.event_bus.subscribeAll(this.battleEndHandler);

    // Create EventBridge (store for cleanup)
    this.activeEventBridge = new EventBridge(this.persistentCtx, battleScene);

    this.mapScene.container.visible = false;
    this.pixiApp.app.stage.addChild(battleScene.container);
    this.activeBattleScene = battleScene;
    this.persistentEngine.startBattle();
  }

  // ═══════════════════════════════════════════════════════════
  // Battle → Map transition
  // ═══════════════════════════════════════════════════════════

  private returnToMap(result: string, node: MapNode, nodeId: string): void {
    if (!this.activeBattleScene || !this.persistentCtx || !this.persistentEngine) return;

    // ── End the battle (engine-level cleanup) ──
    const outcome = result === 'victory' ? 'victory' : 'defeat';
    this.persistentEngine.endBattle(outcome);

    // ── Clean up enemies from persistent context ──
    this.battleFactory.cleanupBattle(this.persistentCtx);

    // ── Destroy EventBridge (unsubscribe from persistent EventBus) ──
    if (this.activeEventBridge) {
      this.activeEventBridge.destroy();
      this.activeEventBridge = null;
    }

    // ── Unsubscribe battle end handler ──
    if (this.battleEndHandler && this.persistentCtx) {
      this.persistentCtx.event_bus.unsubscribeAll(this.battleEndHandler);
      this.battleEndHandler = null;
    }

    // ── Remove BattleScene ──
    // destroy() unregisters global listeners (keydown, log onEntry),
    // destroys the Pixi subtree, and removes from the stage.
    this.activeBattleScene.destroy();
    this.activeBattleScene = null;

    // Update map state
    if (result === 'victory') {
      node.type = MapNodeType.EMPTY;
    }
    node.visited = true;
    this.gameMap.currentNodeId = nodeId;
    this.mapScene.container.visible = true;
    this.refreshPartyDisplay();
    this.mapScene.updateInventoryBadge();
    this.mapScene.refresh();
  }

  // ═══════════════════════════════════════════════════════════
  // Map callbacks
  // ═══════════════════════════════════════════════════════════

  private handleMoveToNode(nodeId: string): void {
    this.gameMap.currentNodeId = nodeId;
    this.refreshPartyDisplay();
    this.mapScene.refresh();

    const chapter = this.gameMap.chapters.get(this.gameMap.currentChapterId);
    if (!chapter) return;

    const node = chapter.nodes.get(nodeId);
    if (!node || node.visited) return;

    if (node.type === MapNodeType.BATTLE) {
      this.enterBattle(nodeId);
    } else if (node.type === MapNodeType.ENCOUNTER) {
      this.enterEncounter(nodeId);
    }
  }

  // ═══════════════════════════════════════════════════════════
  // Enemy resolution
  // ═══════════════════════════════════════════════════════════

  /**
   * Resolve enemy IDs from the current chapter's EnemyPool based on node levelRange.
   * Player state is now in persistent GameContext — no need to pass HP/deck here.
   */
  private resolveEnemyIds(node: MapNode): string[] {
    if (node.levelRange && node.type === MapNodeType.BATTLE) {
      const pool = this.chapterPools.get(this.gameMap.currentChapterId);
      if (pool) {
        const poolRandom = new Random(42);
        const group = pool.pickRandomByLevel(poolRandom, node.levelRange.min, node.levelRange.max);
        if (group) {
          return [...group.enemyIds];
        }
        console.warn(
          `[VibeSpire] No enemy group for level ${node.levelRange.min}-${node.levelRange.max}, using sentry fallback`,
        );
        return ['sentry'];
      }
      console.warn(
        `[VibeSpire] No enemy pool for chapter '${this.gameMap.currentChapterId}', using sentry fallback`,
      );
      return ['sentry'];
    }
    return ['sentry'];
  }

  // ═══════════════════════════════════════════════════════════
  // Encounter flow
  // ═══════════════════════════════════════════════════════════

  private async enterEncounter(nodeId: string): Promise<void> {
    if (this.activeBattleScene || this.activeEncounterScene) return;

    const chapter = this.gameMap.chapters.get(this.gameMap.currentChapterId);
    if (!chapter) return;

    const node = chapter.nodes.get(nodeId);
    if (!node || !node.encounterId) return;

    const encounterDef = this.encounterRegistry.get(node.encounterId);
    if (!encounterDef) {
      console.warn(`[VibeSpire] Encounter '${node.encounterId}' not found, skipping`);
      this.returnEncounterToMap(node, nodeId);
      return;
    }

    // Create and mount EncounterScene
    const encounterScene = new EncounterScene();
    this.pixiApp.app.stage.addChild(encounterScene.container);
    this.activeEncounterScene = encounterScene;
    this.mapScene.container.visible = false;

    // Run encounter stages
    let currentStageId: string | null = encounterDef.startStageId;
    let shouldEnd = false;
    let shouldEnterBattle = false;
    let pendingBattleEnemyIds: string[] = [];
    let pendingBattleName = '';

    while (currentStageId && !shouldEnd && !shouldEnterBattle) {
      const stage = encounterDef.stages.get(currentStageId);
      if (!stage) {
        console.warn(`[VibeSpire] Encounter stage '${currentStageId}' not found, ending`);
        break;
      }

      // Filter choices by conditions
      const validChoices = this.filterEncounterChoices(stage.choices);
      if (validChoices.length === 0) break;

      // Show stage and wait for player choice
      const chosenId = await encounterScene.showStage(stage, validChoices, this.persistentCtx?.gold ?? 0);
      const chosen = validChoices.find((c) => c.id === chosenId);
      if (!chosen) break;

      // Process outcomes through the command interpreter (RPGMaker-style)
      if (!this.persistentCtx) break;

      const result = this.commandInterpreter.run(chosen.outcomes, {
        ctx: this.persistentCtx,
        cardRegistry: this.cardRegistry,
        itemRegistry: this.itemRegistry,
      });

      // Handle flow control signals from the interpreter
      if (result.signal === 'jump') {
        currentStageId = result.stoppedBy?.targetStageId ?? null;
      } else if (result.signal === 'exit') {
        const stoppedBy = result.stoppedBy;
        if (stoppedBy && stoppedBy.type === OutcomeType.ENTER_BATTLE) {
          shouldEnterBattle = true;
          pendingBattleEnemyIds = [...(stoppedBy.enemyIds ?? [])];
          pendingBattleName = stoppedBy.battleName ?? '未知的战斗';
        } else {
          shouldEnd = true;
        }
      }

      // If no advance/end/battle signal, end the stage loop
      if (!shouldEnd && !shouldEnterBattle && currentStageId === stage.id) {
        currentStageId = null;
      }
    }

    // Clean up EncounterScene
    if (this.activeEncounterScene) {
      this.activeEncounterScene.destroy();
      this.activeEncounterScene = null;
    }

    // Transition
    if (shouldEnterBattle) {
      node.visited = true;
      this.enterEncounterBattle(node, nodeId, pendingBattleEnemyIds, pendingBattleName);
    } else {
      this.returnEncounterToMap(node, nodeId);
    }
  }

  /** Evaluate conditions and filter which choices are available. */
  private filterEncounterChoices(choices: readonly EncounterChoice[]): EncounterChoice[] {
    if (!this.persistentCtx) return [...choices];
    const currentHp = this.persistentCtx.player.hp;

    return choices.filter((c) => {
      if (!c.condition || c.condition.type === ConditionType.ALWAYS) return true;
      switch (c.condition.type) {
        case ConditionType.HP_ABOVE:
          return currentHp > (c.condition.value ?? 0);
        case ConditionType.HP_BELOW:
          return currentHp < (c.condition.value ?? 0);
        case ConditionType.GOLD_ABOVE:
          return this.persistentCtx!.gold >= (c.condition.value ?? 0);
        case ConditionType.HAS_CARD:
          return this.persistentCtx!.player.getPersistentCards().some(
            (card) => card.definition.cardId === c.condition!.cardId,
          );
        case ConditionType.HAS_ITEM:
          return this.contextHasItem(c.condition!.itemId ?? '');
        default:
          return true;
      }
    });
  }

  /** Start a battle triggered by an encounter outcome. */
  private enterEncounterBattle(node: MapNode, nodeId: string, enemyIds: string[], _battleName: string): void {
    if (this.activeBattleScene || !this.persistentCtx || !this.persistentEngine) return;

    // Spawn enemies into persistent GameContext
    const encounterConfig: BattleEncounterConfig = { enemyIds };
    this.battleFactory.prepareBattle(this.persistentCtx, encounterConfig);

    // Create BattleScene with persistent context
    const battleScene = new BattleScene();
    battleScene.setContext(this.persistentCtx);
    battleScene.setEngine(this.persistentEngine);

    // Hook battle end → return to map
    this.battleEndHandler = (event: any) => {
      if (event.type === 'battle_ended') {
        setTimeout(() => this.returnToMap(event.result, node, nodeId), 1500);
      }
    };
    this.persistentCtx.event_bus.subscribeAll(this.battleEndHandler);

    this.activeEventBridge = new EventBridge(this.persistentCtx, battleScene);

    this.pixiApp.app.stage.addChild(battleScene.container);
    this.activeBattleScene = battleScene;
    this.persistentEngine.startBattle();
  }

  /** Return to map after encounter ends (no battle triggered). */
  private returnEncounterToMap(node: MapNode, nodeId: string): void {
    node.type = MapNodeType.EMPTY;
    node.visited = true;
    this.gameMap.currentNodeId = nodeId;
    this.mapScene.container.visible = true;
    this.refreshPartyDisplay();
    this.mapScene.updateInventoryBadge();
    this.mapScene.refresh();
  }

  // ═══════════════════════════════════════════════════════════
  // Item helpers (map-level)
  // ═══════════════════════════════════════════════════════════

  /** Check if the player owns an item by itemId anywhere in inventory/equipment. */
  private contextHasItem(itemId: string): boolean {
    if (!this.persistentCtx) return false;
    const inv = this.persistentCtx.player.inventory;
    return [
      inv.weapon,
      inv.equipment,
      inv.accessories[0],
      inv.accessories[1],
      ...inv.items,
    ].some((item) => item?.definition.itemId === itemId);
  }

  /**
   * Use a consumable item from the map.
   * Goes through UseItemAction on the persistent Player — CardEffects
   * execute and publish events just like in battle.
   */
  useMapItem(itemUid: string): void {
    if (!this.persistentCtx || !this.persistentEngine) return;

    this.persistentEngine.useItem(itemUid);

    this.refreshMapState();
  }

  /**
   * Refresh map UI after a map-level action mutates the persistent context.
   */
  private refreshMapState(): void {
    if (!this.persistentCtx) return;
    this.refreshPartyDisplay();
    this.mapScene.setInventoryContext(
      this.persistentCtx.player.inventory,
      this.mapInventoryCallbacks,
    );
  }

  // ═══════════════════════════════════════════════════════════
  // Party display
  // ═══════════════════════════════════════════════════════════

  /** Push current party data to MapScene for HUD display. */
  private refreshPartyDisplay(): void {
    if (!this.persistentCtx) return;
    const player = this.persistentCtx.player;
    const playerHp = player.hp;
    const playerMaxHp = player.maxHp;
    const playerPowers = player.powers.map((p) => ({ name: p.name, amount: p.amount }));
    const companions = this.persistentCtx.companions.map((c) => ({
      name: c.name,
      currentHp: c.hp,
      maxHp: c.maxHp,
      powers: c.powers.map((p) => ({ name: p.name, amount: p.amount })),
    }));

    this.mapScene.setPartyInfo({
      player: {
        name: '铁甲战士',
        currentHp: playerHp,
        maxHp: playerMaxHp,
        powers: playerPowers,
      },
      companions,
    });
  }
}
