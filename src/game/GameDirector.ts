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

import { createDefaultMap } from '../map/defaults';
import { MapNodeType } from '../map/types';
import type { GameMap, MapNode } from '../map/types';

import { RunState, PlayerCharacter } from '../run/state';
import type { DeckEntry, SerializedItem } from '../run/state';
import { Random } from '../core/random';
import type { CardRegistry } from '../data/cards/registry';
import type { CompanionRegistry } from '../data/companions/registry';
import { generateUid, ItemInstance, EquippableItemInstance } from '../items/instance';
import { SlotType } from '../items/definitions';
import { HealAction, LoseHpAction, ChangeMaxHpAction, AddCardAction } from '../actions';
import { UseItemAction, EquipItemAction, UnequipItemAction, AddItemAction, RemoveItemAction } from '../items/actions';
import { CardZone } from '../card/enums';
import { CardInstance } from '../card/instance';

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
 * - Owns RunState (serialization layer for save/load)
 * - Owns persistent GameContext (Player, Companions, Powers, Cards live here)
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
  private runState!: RunState;
  private gameMap!: GameMap;
  private cardRegistry!: CardRegistry;
  private companionRegistry!: CompanionRegistry;
  private itemRegistry!: ItemRegistry;
  private battleFactory!: BattleFactory;
  private chapterPools!: Map<string, EnemyPool>;
  private encounterRegistry!: EncounterRegistry;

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
    this.companionRegistry = createCompanionRegistry();
    this.itemRegistry = createItemRegistry();
    this.battleFactory = new BattleFactory(enemyRegistry, this.companionRegistry, this.itemRegistry, this.cardRegistry);
    this.encounterRegistry = createEncounterRegistry();

    // ── 1b. Create chapter enemy pools ──
    this.chapterPools = new Map();
    this.chapterPools.set('chapter_1', createChapter1EnemyPool());

    // ── 2. Create RunState (initial deck + HP) ──
    const initialDeck: DeckEntry[] = [
      'bash', 'heavy_strike', 'battle_trance',
      'reckless_charge', 'rampart', 'thorns', 'burning_pact',
    ].map((cardId) => ({ cardId, upgraded: false }));

    this.runState = new RunState({
      character: PlayerCharacter.IRONCLAD,
      deck: initialDeck,
      playerState: { currentHp: 72, maxHp: 72 },
    });

    // ── 2a. Give initial equipment ──
    this.grantInitialEquipment();

    // ── 3. Create persistent GameContext (once per run) ──
    const runConfig: RunInitConfig = {
      playerName: '铁甲战士',
      playerHp: this.runState.currentHp,
      playerMaxHp: this.runState.maxHp,
      deck: this.runState.getDeckDefinitions(this.cardRegistry),
      companionIds: ['war_wolf'],
      companionInitialStates: this.runState.companionStates,
      inventory: this.runState.inventory,
    };
    this.persistentCtx = this.battleFactory.createRunContext(runConfig);
    this.persistentEngine = new BattleEngine(this.persistentCtx);

    // ── 3a. Seed companion states in RunState from factory defaults ──
    for (const comp of this.persistentCtx.companions) {
      if (comp.id && !this.runState.companionStates.has(comp.id)) {
        this.runState.companionStates.set(comp.id, {
          currentHp: comp.hp,
          maxHp: comp.maxHp,
        });
      }
    }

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

  /** Grant starting equipment to the player's RunState. */
  private grantInitialEquipment(): void {
    // Pre-equip iron sword in weapon slot
    this.runState.inventory.weapon = {
      itemId: 'iron_sword',
      uid: generateUid(),
      stackCount: 1,
    };

    // Pre-equip leather armor in equipment slot
    this.runState.inventory.equipment = {
      itemId: 'leather_armor',
      uid: generateUid(),
      stackCount: 1,
    };

    // 2× health potions in bag (separate slots, one each)
    this.runState.inventory.items[0] = {
      itemId: 'health_potion',
      uid: generateUid(),
      stackCount: 1,
    };
    this.runState.inventory.items[1] = {
      itemId: 'health_potion',
      uid: generateUid(),
      stackCount: 1,
    };

    // 1× block potion in bag
    this.runState.inventory.items[2] = {
      itemId: 'block_potion',
      uid: generateUid(),
      stackCount: 1,
    };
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
      this.itemRegistry,
      this.runState.inventory,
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

    // Sync serialized state back to RunState
    this.syncAndRefresh();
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

    this.syncAndRefresh();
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

    // ── Sync RunState from persistent Player/Companions ──
    this.runState.syncFromContext(this.persistentCtx);

    // ── Remove BattleScene ──
    this.pixiApp.app.stage.removeChild(this.activeBattleScene.container);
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
      const chosenId = await encounterScene.showStage(stage, validChoices, this.runState.gold);
      const chosen = validChoices.find((c) => c.id === chosenId);
      if (!chosen) break;

      // Process outcomes
      for (const outcome of chosen.outcomes) {
        const signal = this.processEncounterOutcome(outcome);
        if (signal === 'advance') {
          currentStageId = outcome.targetStageId ?? null;
          break;
        }
        if (signal === 'end_encounter') {
          shouldEnd = true;
          break;
        }
        if (signal === 'enter_battle') {
          shouldEnterBattle = true;
          pendingBattleEnemyIds = [...(outcome.enemyIds ?? [])];
          pendingBattleName = outcome.battleName ?? '未知的战斗';
          break;
        }
      }

      // If no advance/end/battle signal, end the stage loop
      if (!shouldEnd && !shouldEnterBattle && currentStageId === stage.id) {
        currentStageId = null;
      }
    }

    // Clean up EncounterScene
    if (this.activeEncounterScene) {
      this.pixiApp.app.stage.removeChild(this.activeEncounterScene.container);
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
    // Read HP from persistent Player if available, else RunState
    const currentHp = this.persistentCtx ? this.persistentCtx.player.hp : this.runState.currentHp;

    return choices.filter((c) => {
      if (!c.condition || c.condition.type === ConditionType.ALWAYS) return true;
      switch (c.condition.type) {
        case ConditionType.HP_ABOVE:
          return currentHp > (c.condition.value ?? 0);
        case ConditionType.HP_BELOW:
          return currentHp < (c.condition.value ?? 0);
        case ConditionType.GOLD_ABOVE:
          return this.runState.gold >= (c.condition.value ?? 0);
        case ConditionType.HAS_CARD:
          return this.runState.deck.some((d) => d.cardId === c.condition!.cardId);
        case ConditionType.HAS_ITEM:
          return this.runStateHasItem(c.condition!.itemId ?? '');
        default:
          return true;
      }
    });
  }

  /**
   * Process a single encounter outcome.
   *
   * State changes go through the Action system on the persistent GameContext
   * (HealAction, LoseHpAction, ChangeMaxHpAction, etc.) so that Power hooks
   * and EventBus events fire correctly even outside of battle.
   *
   * Gold remains a direct RunState mutation (meta-currency, not on Character).
   */
  private processEncounterOutcome(outcome: EncounterOutcome): 'continue' | 'end_encounter' | 'advance' | 'enter_battle' {
    const ctx = this.persistentCtx;
    const player = ctx?.player;

    switch (outcome.type) {
      case OutcomeType.HEAL: {
        if (!player) break;
        const amount = outcome.value && outcome.value >= 999 ? player.maxHp - player.hp : (outcome.value ?? 0);
        if (amount > 0 && ctx) {
          ctx.action_queue.push(new HealAction(player, amount));
          ctx.action_queue.runAll(ctx);
        }
        break;
      }
      case OutcomeType.DAMAGE: {
        if (!player || !ctx) break;
        ctx.action_queue.push(new LoseHpAction(player, outcome.value ?? 0));
        ctx.action_queue.runAll(ctx);
        break;
      }
      case OutcomeType.GAIN_GOLD:
        this.runState.modifyGold(outcome.value ?? 0);
        break;
      case OutcomeType.LOSE_GOLD:
        this.runState.modifyGold(-(outcome.value ?? 0));
        break;
      case OutcomeType.GAIN_CARD: {
        if (!outcome.cardId || !player || !ctx) break;
        const cardDef = this.cardRegistry.get(outcome.cardId);
        if (!cardDef) break;
        const card = new CardInstance(cardDef);
        ctx.action_queue.push(new AddCardAction(card, player, CardZone.DRAW_PILE));
        ctx.action_queue.runAll(ctx);
        // Also update RunState deck for serialization
        this.runState.addCard(outcome.cardId, outcome.upgraded ?? false);
        break;
      }
      case OutcomeType.REMOVE_CARD: {
        if (!outcome.cardId || !player || !ctx) break;
        // Search all card zones for a matching card
        const zones = [player.drawPile, player.hand, player.discardPile, player.exhaustPile, player.limbo, player.removedPile];
        for (const zone of zones) {
          const idx = zone.findIndex((c) => c.definition.cardId === outcome.cardId);
          if (idx !== -1) {
            const card = zone[idx]!;
            // Simply splice out — RemoveCardAction is for "removed from combat", but here we want permanent removal from deck
            zone.splice(idx, 1);
            break;
          }
        }
        // Update RunState deck
        this.runState.removeCard(outcome.cardId);
        break;
      }
      case OutcomeType.UPGRADE_CARD: {
        // Upgrade is tracked at RunState/DeckEntry level.
        // CardInstance doesn't have an upgraded flag — card stats
        // don't change at runtime until card upgrade is implemented.
        if (outcome.cardId) {
          this.runState.upgradeCard(outcome.cardId);
        }
        break;
      }
      case OutcomeType.INCREASE_MAX_HP: {
        if (!player || !ctx) break;
        ctx.action_queue.push(new ChangeMaxHpAction(player, outcome.value ?? 0));
        ctx.action_queue.runAll(ctx);
        break;
      }
      case OutcomeType.DECREASE_MAX_HP: {
        if (!player || !ctx) break;
        ctx.action_queue.push(new ChangeMaxHpAction(player, -(outcome.value ?? 0)));
        ctx.action_queue.runAll(ctx);
        break;
      }
      case OutcomeType.GAIN_ITEM: {
        if (!outcome.itemId || !player || !ctx) break;
        const def = this.itemRegistry.get(outcome.itemId);
        if (!def) break;
        const item = new ItemInstance(def, generateUid());
        ctx.action_queue.push(new AddItemAction(player, item));
        ctx.action_queue.runAll(ctx);
        break;
      }
      case OutcomeType.LOSE_ITEM: {
        if (!outcome.itemId || !player || !ctx) break;
        // Find first item matching itemId in inventory
        const inv = player.inventory;
        for (const slot of inv.items) {
          if (slot && slot.definition.itemId === outcome.itemId) {
            ctx.action_queue.push(new RemoveItemAction(player, slot.uid, 'dropped'));
            ctx.action_queue.runAll(ctx);
            break;
          }
        }
        break;
      }
      case OutcomeType.ADVANCE:
        return 'advance';
      case OutcomeType.END_ENCOUNTER:
        return 'end_encounter';
      case OutcomeType.ENTER_BATTLE:
        return 'enter_battle';
    }

    // Sync RunState from persistent context after each outcome
    if (ctx) {
      this.runState.syncFromContext(ctx);
    }
    return 'continue';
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
  private runStateHasItem(itemId: string): boolean {
    const inv = this.runState.inventory;
    const check = (s: SerializedItem | null) => s !== null && s.itemId === itemId;
    if (check(inv.weapon)) return true;
    if (check(inv.equipment)) return true;
    if (check(inv.accessories[0]) || check(inv.accessories[1])) return true;
    return inv.items.some(check);
  }

  /**
   * Use a consumable item from the map.
   * Goes through UseItemAction on the persistent Player — CardEffects
   * execute and publish events just like in battle.
   */
  useMapItem(itemUid: string): void {
    if (!this.persistentCtx || !this.persistentEngine) return;

    this.persistentEngine.useItem(itemUid);

    // Sync serialized state and refresh map display
    this.syncAndRefresh();
  }

  /**
   * Sync RunState from persistent GameContext and refresh map HUD.
   * Called after any map-level action that mutates the persistent Player.
   *
   * Important: syncFromContext() creates a new SerializedInventory object,
   * so we must re-pass the reference to MapScene — otherwise it reads stale data.
   */
  private syncAndRefresh(): void {
    if (!this.persistentCtx) return;
    this.runState.syncFromContext(this.persistentCtx);
    // Update party info BEFORE setInventoryContext, because
    // setInventoryContext → updateInventoryBadge → refresh() reads partyInfo.
    this.refreshPartyDisplay();
    this.mapScene.setInventoryContext(
      this.itemRegistry,
      this.runState.inventory,
      this.mapInventoryCallbacks,
    );
  }

  // ═══════════════════════════════════════════════════════════
  // Party display
  // ═══════════════════════════════════════════════════════════

  /** Push current party data to MapScene for HUD display. */
  private refreshPartyDisplay(): void {
    // Read from persistent GameContext if available, fall back to RunState
    const playerHp = this.persistentCtx
      ? this.persistentCtx.player.hp
      : this.runState.currentHp;
    const playerMaxHp = this.persistentCtx
      ? this.persistentCtx.player.maxHp
      : this.runState.maxHp;

    const playerPowers = this.persistentCtx
      ? this.persistentCtx.player.powers.map((p) => ({ name: p.name, amount: p.amount }))
      : [];

    const companions = this.persistentCtx
      ? this.persistentCtx.companions.map((c) => ({
          name: c.name,
          currentHp: c.hp,
          maxHp: c.maxHp,
          powers: c.powers.map((p) => ({ name: p.name, amount: p.amount })),
        }))
      : [...this.runState.companionStates.entries()].map(([id, state]) => {
          const def = this.companionRegistry.get(id);
          return {
            name: def?.name ?? id,
            currentHp: state.currentHp,
            maxHp: state.maxHp,
            powers: [] as Array<{ name: string; amount: number }>,
          };
        });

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
