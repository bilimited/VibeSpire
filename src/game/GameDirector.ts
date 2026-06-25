import { MapScene } from '../ui/MapScene';
import { BattleScene } from '../ui/BattleScene';
import { EventBridge } from '../ui/EventBridge';

import { BattleFactory } from '../battle/factory';
import type { BattleConfig } from '../battle/factory';

import { createCardRegistry } from '../data/cards';
import { createEnemyRegistry, createCompanionRegistry, createChapter1EnemyPool } from '../data/index';
import type { EnemyPool } from '../data/index';

import { createDefaultMap } from '../map/defaults';
import { MapNodeType } from '../map/types';
import type { GameMap, MapNode } from '../map/types';

import { RunState, PlayerCharacter } from '../run/state';
import type { DeckEntry } from '../run/state';
import { Random } from '../core/random';
import type { CardRegistry } from '../data/cards/registry';
import type { CompanionRegistry } from '../data/companions/registry';

import type { PixiApp } from '../ui/PixiApp';
import type { BattleScene as BattleSceneT } from '../ui/BattleScene';
import type { BattleEngine } from '../battle/engine';

/**
 * GameDirector — central orchestrator for the game flow.
 *
 * Owns the high-level lifecycle:
 *   map exploration → battle → map (repeat)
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
  private battleFactory!: BattleFactory;
  private chapterPools!: Map<string, EnemyPool>;

  // Scenes
  private mapScene!: MapScene;
  private activeBattleScene: BattleSceneT | null = null;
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
    this.battleFactory = new BattleFactory(enemyRegistry, this.companionRegistry);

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

    // ── 3. Create game map ──
    this.gameMap = createDefaultMap();

    // ── 4. Create & mount map scene ──
    this.mapScene = new MapScene();
    this.mapScene.setMap(this.gameMap);
    this.pixiApp.app.stage.addChild(this.mapScene.container);

    // ── 5. Wire map callbacks ──
    this.mapScene.onMoveToNode = (nodeId) => this.handleMoveToNode(nodeId);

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
    if (node && node.type === MapNodeType.BATTLE && !node.visited) {
      this.enterBattle(nodeId);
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
    };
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
