import { MapScene } from '../ui/MapScene';
import type { MapInventoryCallbacks } from '../ui/MapScene';
import { BattleScene } from '../ui/BattleScene';
import { EncounterScene } from '../ui/EncounterScene';
import { EventBridge } from '../ui/EventBridge';

import { BattleFactory } from '../battle/factory';
import type { BattleConfig } from '../battle/factory';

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
import { generateUid } from '../items/instance';
import { SlotType, ItemUseTiming } from '../items/definitions';

import type { PixiApp } from '../ui/PixiApp';
import type { BattleScene as BattleSceneT } from '../ui/BattleScene';
import type { BattleEngine } from '../battle/engine';

/**
 * GameDirector — central orchestrator for the game flow.
 *
 * Owns the high-level lifecycle:
 *   map exploration → battle / encounter → map (repeat)
 *
 * Responsibilities:
 * - Owns RunState (cross-battle persistence: deck, HP, gold)
 * - Owns GameMap (chapter / node graph state)
 * - Owns BattleFactory (creates battles from configs)
 * - Manages MapScene ↔ BattleScene transitions
 * - Resolves battle configs from RunState + MapNode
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

  // Scenes
  private mapScene!: MapScene;
  private activeBattleScene: BattleSceneT | null = null;
  private activeEncounterScene: EncounterScene | null = null;
  private activeEngine: BattleEngine | null = null;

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
    this.battleFactory = new BattleFactory(enemyRegistry, this.companionRegistry, this.itemRegistry);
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

    // ── 3. Create game map ──
    this.gameMap = createDefaultMap();

    // ── 4. Create & mount map scene ──
    this.mapScene = new MapScene();
    this.mapScene.setMap(this.gameMap);
    this.pixiApp.app.stage.addChild(this.mapScene.container);

    // ── 5. Wire map callbacks ──
    this.mapScene.onMoveToNode = (nodeId) => this.handleMoveToNode(nodeId);

    // ── 5b. Wire map inventory ──
    this.wireMapInventory();

    // ── 6. Push party status to map HUD ──
    this.refreshPartyDisplay();

    // ── 7. Tick loop: drive battle scene when active ──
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
      durability: 50,
      stackCount: 1,
    };

    // Pre-equip leather armor in equipment slot
    this.runState.inventory.equipment = {
      itemId: 'leather_armor',
      uid: generateUid(),
      durability: 40,
      stackCount: 1,
    };

    // 2× health potions in bag
    this.runState.inventory.items[0] = {
      itemId: 'health_potion',
      uid: generateUid(),
      durability: 0,
      stackCount: 2,
    };

    // 1× block potion in bag
    this.runState.inventory.items[1] = {
      itemId: 'block_potion',
      uid: generateUid(),
      durability: 0,
      stackCount: 1,
    };
  }

  // ═══════════════════════════════════════════════════════════
  // Map inventory
  // ═══════════════════════════════════════════════════════════

  private wireMapInventory(): void {
    const callbacks: MapInventoryCallbacks = {
      onEquipItem: (uid) => this.handleMapEquipItem(uid),
      onUnequipItem: (slot) => this.handleMapUnequipItem(slot),
      onUseItem: (uid) => this.handleMapUseItem(uid),
    };
    this.mapScene.setInventoryContext(
      this.itemRegistry,
      this.runState.inventory,
      callbacks,
    );
  }

  /** Equip an item from the bag to its matching equipment slot. */
  private handleMapEquipItem(uid: string): void {
    const inv = this.runState.inventory;

    // Find item in bag
    const bagIdx = inv.items.findIndex((s) => s !== null && s.uid === uid);
    if (bagIdx === -1) return;
    const item = inv.items[bagIdx]!;

    // Look up definition for slot type
    const def = this.itemRegistry.get(item.itemId);
    if (!def || !def.slotType) return;

    const slot = def.slotType;

    // If target slot occupied, swap old item to bag
    let oldEquipped: SerializedItem | null = null;
    switch (slot) {
      case SlotType.WEAPON:
        oldEquipped = inv.weapon;
        inv.weapon = item;
        break;
      case SlotType.EQUIPMENT:
        oldEquipped = inv.equipment;
        inv.equipment = item;
        break;
      case SlotType.ACCESSORY_1:
        oldEquipped = inv.accessories[0];
        inv.accessories[0] = item;
        break;
      case SlotType.ACCESSORY_2:
        oldEquipped = inv.accessories[1];
        inv.accessories[1] = item;
        break;
    }

    // Remove from bag
    inv.items[bagIdx] = null;

    // Put old equipped item back in bag (if any)
    if (oldEquipped) {
      const freeIdx = inv.items.findIndex((s) => s === null);
      if (freeIdx !== -1) {
        inv.items[freeIdx] = oldEquipped;
      }
    }

    this.mapScene.updateInventoryBadge();
    this.refreshPartyDisplay();
  }

  /** Unequip an item from a slot back to the bag. */
  private handleMapUnequipItem(slot: SlotType): void {
    const inv = this.runState.inventory;

    // Extract item from slot
    let item: SerializedItem | null = null;
    switch (slot) {
      case SlotType.WEAPON:
        item = inv.weapon;
        inv.weapon = null;
        break;
      case SlotType.EQUIPMENT:
        item = inv.equipment;
        inv.equipment = null;
        break;
      case SlotType.ACCESSORY_1:
        item = inv.accessories[0];
        inv.accessories[0] = null;
        break;
      case SlotType.ACCESSORY_2:
        item = inv.accessories[1];
        inv.accessories[1] = null;
        break;
    }
    if (!item) return;

    // Put in bag
    const freeIdx = inv.items.findIndex((s) => s === null);
    if (freeIdx !== -1) {
      inv.items[freeIdx] = item;
    }

    this.mapScene.updateInventoryBadge();
    this.refreshPartyDisplay();
  }

  /** Use a consumable item on the map. */
  private handleMapUseItem(uid: string): void {
    const inv = this.runState.inventory;

    // Find item in bag
    const bagIdx = inv.items.findIndex((s) => s !== null && s.uid === uid);
    if (bagIdx === -1) return;
    const item = inv.items[bagIdx]!;

    // Look up definition
    const def = this.itemRegistry.get(item.itemId);
    if (!def || !def.isConsumable) return;

    // Check timing — BATTLE_ONLY items cannot be used on map
    if (def.useTiming === ItemUseTiming.BATTLE_ONLY) return;

    // Apply consumable effects (map-level: direct RunState mutation)
    for (const effect of def.consumableEffects) {
      switch (effect.effectType) {
        case 'heal':
          this.runState.heal(effect.amount ?? 0);
          break;
        // Other effect types (gain_block, gain_energy, draw_cards, deal_damage,
        // apply_power) are battle-only and shouldn't appear on ANYTIME items,
        // but we silently skip them just in case.
      }
    }

    // Reduce stack or remove
    if (item.stackCount > 1) {
      item.stackCount -= 1;
    } else {
      inv.items[bagIdx] = null;
    }

    this.mapScene.updateInventoryBadge();
    this.refreshPartyDisplay();
  }

  // ═══════════════════════════════════════════════════════════
  // Map → Battle transition
  // ═══════════════════════════════════════════════════════════

  private enterBattle(nodeId: string): void {
    if (this.activeBattleScene) return;

    const chapter = this.gameMap.chapters.get(this.gameMap.currentChapterId);
    if (!chapter) return;

    const node = chapter.nodes.get(nodeId);
    if (!node) return;

    const config = this.resolveBattleConfig(node);
    const { ctx, engine } = this.battleFactory.create(config);

    const battleScene = new BattleScene();
    battleScene.setContext(ctx);
    battleScene.setEngine(engine);

    // Hook battle end → return to map
    ctx.event_bus.subscribeAll((event) => {
      if (event.type === 'battle_ended') {
        setTimeout(() => this.returnToMap(event.result, node, nodeId), 1500);
      }
    });

    new EventBridge(ctx, battleScene);

    // Store engine for getBattleResult() on return
    this.activeEngine = engine;

    // On first battle, seed companion states from factory defaults
    if (this.runState.companionStates.size === 0) {
      for (const comp of ctx.companions) {
        if (comp.id) {
          this.runState.companionStates.set(comp.id, {
            currentHp: comp.hp,
            maxHp: comp.maxHp,
          });
        }
      }
    }

    this.mapScene.container.visible = false;
    this.pixiApp.app.stage.addChild(battleScene.container);
    this.activeBattleScene = battleScene;
    engine.start();
  }

  // ═══════════════════════════════════════════════════════════
  // Battle → Map transition
  // ═══════════════════════════════════════════════════════════

  private returnToMap(result: string, node: MapNode, nodeId: string): void {
    if (!this.activeBattleScene) return;

    // ── Sync battle result → RunState ──
    if (this.activeEngine) {
      const br = this.activeEngine.getBattleResult();
      this.runState.playerState = { ...br.player };
      for (const cs of br.companions) {
        this.runState.companionStates.set(cs.id, {
          currentHp: cs.currentHp,
          maxHp: cs.maxHp,
        });
      }
      // Sync inventory back to RunState
      this.runState.inventory = br.inventory;
      this.activeEngine = null;
    }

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
  // Battle config resolution
  // ═══════════════════════════════════════════════════════════

  /**
   * Resolve a BattleConfig from the current RunState and the given MapNode.
   *
   * Reads the player's deck and HP from RunState (cross-battle persistence).
   * Selects enemies from the current chapter's EnemyPool based on node levelRange.
   */
  private resolveBattleConfig(node: MapNode): BattleConfig {
    const deckDefs = this.runState.getDeckDefinitions(this.cardRegistry);

    // Resolve enemyIds from the current chapter's pool using node level range
    let enemyIds: string[];
    if (node.levelRange && node.type === MapNodeType.BATTLE) {
      const pool = this.chapterPools.get(this.gameMap.currentChapterId);
      if (pool) {
        const poolRandom = new Random(42);
        const group = pool.pickRandomByLevel(poolRandom, node.levelRange.min, node.levelRange.max);
        if (group) {
          enemyIds = [...group.enemyIds];
        } else {
          console.warn(
            `[VibeSpire] No enemy group for level ${node.levelRange.min}-${node.levelRange.max}, using sentry fallback`,
          );
          enemyIds = ['sentry'];
        }
      } else {
        console.warn(
          `[VibeSpire] No enemy pool for chapter '${this.gameMap.currentChapterId}', using sentry fallback`,
        );
        enemyIds = ['sentry'];
      }
    } else {
      // Node has no levelRange (e.g. legacy data or non-BATTLE)
      enemyIds = ['sentry'];
    }

    return {
      playerName: '铁甲战士',
      playerHp: this.runState.currentHp,
      playerMaxHp: this.runState.maxHp,
      deck: deckDefs,
      enemyIds,
      companionIds: ['war_wolf'],
      companionInitialStates: this.runState.companionStates,
      inventory: this.runState.inventory,
    };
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
    return choices.filter((c) => {
      if (!c.condition || c.condition.type === ConditionType.ALWAYS) return true;
      switch (c.condition.type) {
        case ConditionType.HP_ABOVE:
          return this.runState.currentHp > (c.condition.value ?? 0);
        case ConditionType.HP_BELOW:
          return this.runState.currentHp < (c.condition.value ?? 0);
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

  /** Process a single outcome, mutating RunState. Returns flow control signal. */
  private processEncounterOutcome(outcome: EncounterOutcome): 'continue' | 'end_encounter' | 'advance' | 'enter_battle' {
    switch (outcome.type) {
      case OutcomeType.HEAL:
        if (outcome.value && outcome.value >= 999) {
          this.runState.healToFull();
        } else {
          this.runState.heal(outcome.value ?? 0);
        }
        break;
      case OutcomeType.DAMAGE:
        this.runState.takeDamage(outcome.value ?? 0);
        break;
      case OutcomeType.GAIN_GOLD:
        this.runState.modifyGold(outcome.value ?? 0);
        break;
      case OutcomeType.LOSE_GOLD:
        this.runState.modifyGold(-(outcome.value ?? 0));
        break;
      case OutcomeType.GAIN_CARD:
        if (outcome.cardId) {
          this.runState.addCard(outcome.cardId, outcome.upgraded ?? false);
        }
        break;
      case OutcomeType.REMOVE_CARD:
        if (outcome.cardId) {
          this.runState.removeCard(outcome.cardId);
        }
        break;
      case OutcomeType.UPGRADE_CARD:
        if (outcome.cardId) {
          this.runState.upgradeCard(outcome.cardId);
        }
        break;
      case OutcomeType.INCREASE_MAX_HP:
        this.runState.increaseMaxHp(outcome.value ?? 0);
        break;
      case OutcomeType.DECREASE_MAX_HP:
        this.runState.decreaseMaxHp(outcome.value ?? 0);
        break;
      case OutcomeType.GAIN_ITEM:
        if (outcome.itemId) {
          this.grantItem(outcome.itemId);
        }
        break;
      case OutcomeType.LOSE_ITEM:
        if (outcome.itemId) {
          this.removeItemById(outcome.itemId);
        }
        break;
      case OutcomeType.ADVANCE:
        return 'advance';
      case OutcomeType.END_ENCOUNTER:
        return 'end_encounter';
      case OutcomeType.ENTER_BATTLE:
        return 'enter_battle';
    }
    return 'continue';
  }

  /** Start a battle triggered by an encounter outcome. */
  private enterEncounterBattle(node: MapNode, nodeId: string, enemyIds: string[], _battleName: string): void {
    if (this.activeBattleScene) return;

    const config: BattleConfig = {
      playerName: '铁甲战士',
      playerHp: this.runState.currentHp,
      playerMaxHp: this.runState.maxHp,
      deck: this.runState.getDeckDefinitions(this.cardRegistry),
      enemyIds,
      companionIds: ['war_wolf'],
      companionInitialStates: this.runState.companionStates,
      inventory: this.runState.inventory,
    };

    const { ctx, engine } = this.battleFactory.create(config);
    const battleScene = new BattleScene();
    battleScene.setContext(ctx);
    battleScene.setEngine(engine);

    ctx.event_bus.subscribeAll((event) => {
      if (event.type === 'battle_ended') {
        setTimeout(() => this.returnToMap(event.result, node, nodeId), 1500);
      }
    });

    new EventBridge(ctx, battleScene);
    this.activeEngine = engine;

    // Seed companion states on first battle
    if (this.runState.companionStates.size === 0) {
      for (const comp of ctx.companions) {
        if (comp.id) {
          this.runState.companionStates.set(comp.id, {
            currentHp: comp.hp,
            maxHp: comp.maxHp,
          });
        }
      }
    }

    this.pixiApp.app.stage.addChild(battleScene.container);
    this.activeBattleScene = battleScene;
    engine.start();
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

  /** Grant an item to the player's RunState inventory. */
  private grantItem(itemId: string): void {
    const def = this.itemRegistry.get(itemId);
    if (!def) {
      console.warn(`[VibeSpire] Item '${itemId}' not found in ItemRegistry`);
      return;
    }

    const serialized: SerializedItem = {
      itemId,
      uid: generateUid(),
      durability: def.maxDurability,
      stackCount: 1,
    };

    if (!this.runState.addItemToMap(serialized)) {
      console.warn(`[VibeSpire] Inventory full, cannot acquire item '${itemId}'`);
    }
  }

  /** Remove an item by itemId from the player's RunState inventory. */
  private removeItemById(itemId: string): void {
    const inv = this.runState.inventory;
    // Find the first item matching the itemId
    for (let i = 0; i < inv.items.length; i++) {
      if (inv.items[i]?.itemId === itemId) {
        this.runState.removeItemFromMap(inv.items[i]!.uid);
        return;
      }
    }
    // Also check equipped slots
    if (inv.weapon?.itemId === itemId) {
      this.runState.removeItemFromMap(inv.weapon.uid);
      return;
    }
    if (inv.equipment?.itemId === itemId) {
      this.runState.removeItemFromMap(inv.equipment.uid);
      return;
    }
    for (const acc of inv.accessories) {
      if (acc?.itemId === itemId) {
        this.runState.removeItemFromMap(acc.uid);
        return;
      }
    }
  }

  // ═══════════════════════════════════════════════════════════
  // Party display
  // ═══════════════════════════════════════════════════════════

  /** Push current RunState party data to MapScene for HUD display. */
  private refreshPartyDisplay(): void {
    const companions = [...this.runState.companionStates.entries()].map(([id, state]) => {
      const def = this.companionRegistry.get(id);
      return {
        name: def?.name ?? id,
        currentHp: state.currentHp,
        maxHp: state.maxHp,
      };
    });

    this.mapScene.setPartyInfo({
      player: {
        name: '铁甲战士',
        currentHp: this.runState.currentHp,
        maxHp: this.runState.maxHp,
      },
      companions,
    });
  }
}
