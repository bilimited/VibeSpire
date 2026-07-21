import type { EnemyPool } from '../data/enemy_groups';
import { SlotType } from '../items/definitions';
import { EquipItemAction, UnequipItemAction, UseItemAction } from '../items/actions';
import { Random } from '../core/random';
import type { GameContext } from '../core/context';
import { MapNodeType } from '../map/types';
import type { GameMap, MapNode } from '../map/types';
import { MapScene } from '../ui/MapScene';
import type { MapInventoryCallbacks } from '../ui/MapScene';
import type { PixiApp } from '../ui/PixiApp';
import { BattleSession } from './BattleSession';
import type { BattleOutcome } from './BattleSession';
import { EncounterRunner } from './EncounterRunner';
import { createDefaultRun } from './RunBootstrap';

/** Coordinates top-level routing between the map, encounters, and battles. */
export class GameDirector {
  private gameMap!: GameMap;
  private ctx!: GameContext;
  private chapterPools!: Map<string, EnemyPool>;

  private mapScene!: MapScene;
  private mapInventoryCallbacks!: MapInventoryCallbacks;
  private battleSession!: BattleSession;
  private encounterRunner!: EncounterRunner;

  constructor(private readonly pixiApp: PixiApp) {}

  async start(): Promise<void> {
    const runtime = createDefaultRun();
    this.ctx = runtime.context;
    this.gameMap = runtime.gameMap;
    this.chapterPools = runtime.chapterPools;

    this.battleSession = new BattleSession(
      this.pixiApp.stage,
      runtime.context,
      runtime.engine,
      runtime.battleFactory,
    );
    this.encounterRunner = new EncounterRunner(
      this.pixiApp.stage,
      runtime.context,
      runtime.encounterRegistry,
      runtime.cardRegistry,
      runtime.itemRegistry,
    );

    this.mapScene = new MapScene();
    this.mapScene.setMap(this.gameMap);
    this.mapScene.onMoveToNode = (nodeId) => this.handleMoveToNode(nodeId);
    this.pixiApp.stage.addChild(this.mapScene.container);

    this.wireMapInventory();
    this.refreshPartyDisplay();

    this.pixiApp.app.ticker.add((ticker) => {
      this.battleSession.update(ticker.deltaMS);
    });

    console.log(
      '%c[VibeSpire] %cMap ready — Click nodes to explore',
      'color: #ffaa00; font-weight: bold',
      'color: #aaa',
    );
  }

  // ── Map inventory ──────────────────────────────────────

  private wireMapInventory(): void {
    this.mapInventoryCallbacks = {
      onEquipItem: (uid) => this.handleMapEquipItem(uid),
      onUnequipItem: (slot) => this.handleMapUnequipItem(slot),
      onUseItem: (uid) => this.useMapItem(uid),
    };
    this.mapScene.setInventoryContext(
      this.ctx.player.inventory,
      this.mapInventoryCallbacks,
    );
  }

  private handleMapEquipItem(uid: string): void {
    this.ctx.action_queue.push(new EquipItemAction(this.ctx.player, uid));
    this.ctx.action_queue.runAll(this.ctx);
    this.refreshMapState();
  }

  private handleMapUnequipItem(slot: SlotType): void {
    this.ctx.action_queue.push(new UnequipItemAction(this.ctx.player, slot));
    this.ctx.action_queue.runAll(this.ctx);
    this.refreshMapState();
  }

  useMapItem(itemUid: string): void {
    this.ctx.action_queue.push(new UseItemAction(this.ctx.player, itemUid));
    this.ctx.action_queue.runAll(this.ctx);
    this.refreshMapState();
  }

  // ── Map routing ────────────────────────────────────────

  private handleMoveToNode(nodeId: string): void {
    this.gameMap.currentNodeId = nodeId;
    this.refreshPartyDisplay();
    this.mapScene.refresh();

    const chapter = this.gameMap.chapters.get(this.gameMap.currentChapterId);
    const node = chapter?.nodes.get(nodeId);
    if (!node || node.visited) return;

    if (node.type === MapNodeType.BATTLE) {
      this.enterBattle(node, nodeId);
    } else if (node.type === MapNodeType.ENCOUNTER) {
      void this.enterEncounter(node, nodeId);
    }
  }

  private enterBattle(node: MapNode, nodeId: string): void {
    if (this.battleSession.isActive || this.encounterRunner.isActive) return;
    this.startBattle(node, nodeId, this.resolveEnemyIds(node));
  }

  private startBattle(node: MapNode, nodeId: string, enemyIds: readonly string[]): void {
    this.mapScene.container.visible = false;
    const started = this.battleSession.start(
      enemyIds,
      (outcome) => this.completeBattle(outcome, node, nodeId),
    );
    if (!started) this.mapScene.container.visible = true;
  }

  private completeBattle(outcome: BattleOutcome, node: MapNode, nodeId: string): void {
    if (outcome === 'victory') node.type = MapNodeType.EMPTY;
    node.visited = true;
    this.gameMap.currentNodeId = nodeId;
    this.mapScene.container.visible = true;
    this.refreshMapState();
  }

  private async enterEncounter(node: MapNode, nodeId: string): Promise<void> {
    if (this.battleSession.isActive || this.encounterRunner.isActive || !node.encounterId) return;

    this.mapScene.container.visible = false;
    try {
      const result = await this.encounterRunner.run(node.encounterId);
      if (result.kind === 'battle') {
        node.visited = true;
        this.startBattle(node, nodeId, result.enemyIds);
      } else {
        this.completeEncounter(node, nodeId);
      }
    } catch (error) {
      console.error('Encounter failed:', error);
      this.completeEncounter(node, nodeId);
    }
  }

  private completeEncounter(node: MapNode, nodeId: string): void {
    node.type = MapNodeType.EMPTY;
    node.visited = true;
    this.gameMap.currentNodeId = nodeId;
    this.mapScene.container.visible = true;
    this.refreshMapState();
  }

  // ── Content resolution ─────────────────────────────────

  private resolveEnemyIds(node: MapNode): string[] {
    if (!node.levelRange || node.type !== MapNodeType.BATTLE) return ['sentry'];

    const pool = this.chapterPools.get(this.gameMap.currentChapterId);
    if (!pool) {
      console.warn(
        `[VibeSpire] No enemy pool for chapter '${this.gameMap.currentChapterId}', using sentry fallback`,
      );
      return ['sentry'];
    }

    const group = pool.pickRandomByLevel(
      new Random(42),
      node.levelRange.min,
      node.levelRange.max,
    );
    if (group) return [...group.enemyIds];

    console.warn(
      `[VibeSpire] No enemy group for level ${node.levelRange.min}-${node.levelRange.max}, using sentry fallback`,
    );
    return ['sentry'];
  }

  // ── Map presentation ───────────────────────────────────

  private refreshMapState(): void {
    this.refreshPartyDisplay();
    this.mapScene.setInventoryContext(
      this.ctx.player.inventory,
      this.mapInventoryCallbacks,
    );
  }

  private refreshPartyDisplay(): void {
    const player = this.ctx.player;
    this.mapScene.setPartyInfo({
      player: {
        name: player.name,
        currentHp: player.hp,
        maxHp: player.maxHp,
        powers: player.powers.map((power) => ({
          name: power.name,
          amount: power.amount,
        })),
      },
      companions: this.ctx.companions.map((companion) => ({
        name: companion.name,
        currentHp: companion.hp,
        maxHp: companion.maxHp,
        powers: companion.powers.map((power) => ({
          name: power.name,
          amount: power.amount,
        })),
      })),
    });
  }
}
