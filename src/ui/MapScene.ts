import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './components/colors';
import { DESIGN_W, MAP, MAP_NODE_POSITIONS, TYPO } from './layout';
import { getNeighbors } from '../map/types';
import { createEdgesGraphic } from './components/MapEdgeRenderer';
import { MapNodeContainer } from './components/MapNodeContainer';

import type { GameMap, MapChapter } from '../map/types';

/**
 * Map exploration scene.
 *
 * Renders the current chapter as a node graph. The player clicks
 * reachable nodes to move, or clicks the current node to enter battle.
 *
 * Uses destroy-and-rebuild on every refresh() call (same pattern
 * as BattleScene components).
 */
export class MapScene {
  readonly container: Container;
  private edgesLayer: Container;
  private nodesLayer: Container;
  private hudLayer: Container;

  private gameMap: GameMap | null = null;
  private chapter: MapChapter | null = null;
  private nodeContainers: MapNodeContainer[] = [];

  /** Fired when the player clicks a reachable node to move there. */
  onMoveToNode: ((nodeId: string) => void) | null = null;

  /** Fired when the player clicks the current node to enter battle. */
  onEnterNode: ((nodeId: string) => void) | null = null;

  constructor() {
    this.container = new Container();

    // Background
    const bg = new Graphics();
    bg.rect(0, 0, DESIGN_W, 720).fill({ color: COLORS.bg, alpha: 1 });
    this.container.addChild(bg);

    this.edgesLayer = new Container();
    this.nodesLayer = new Container();
    this.hudLayer = new Container();

    this.container.addChild(this.edgesLayer);
    this.container.addChild(this.nodesLayer);
    this.container.addChild(this.hudLayer);
  }

  setMap(gameMap: GameMap): void {
    this.gameMap = gameMap;
    this.chapter = gameMap.chapters.get(gameMap.currentChapterId) ?? null;
    this.refresh();
  }

  /** Full rebuild: edges → nodes → HUD. Call after any state change. */
  refresh(): void {
    if (!this.gameMap || !this.chapter) return;

    this.edgesLayer.removeChildren();
    this.nodesLayer.removeChildren();
    this.hudLayer.removeChildren();

    const currentNodeId = this.gameMap.currentNodeId;
    const neighbors = new Set(getNeighbors(this.chapter, currentNodeId));

    // ── Edges ──
    const edgesGfx = createEdgesGraphic(this.chapter, currentNodeId, neighbors);
    this.edgesLayer.addChild(edgesGfx);

    // ── Nodes ──
    this.nodeContainers = [];
    for (const node of this.chapter.nodes.values()) {
      const pos = MAP_NODE_POSITIONS[node.id];
      if (!pos) continue;

      const isCurrent = node.id === currentNodeId;
      const isNeighbor = neighbors.has(node.id);

      const nc = new MapNodeContainer(node, {
        isCurrent,
        isNeighbor,
        isCleared: node.cleared,
        isHovered: false,
      });

      nc.x = pos.x;
      nc.y = pos.y;

      nc.onClick = (nodeId) => {
        if (nodeId === currentNodeId) {
          // Enter / re-enter battle
          if (this.onEnterNode) this.onEnterNode(nodeId);
        } else if (neighbors.has(nodeId)) {
          // Move to neighbor
          if (this.onMoveToNode) this.onMoveToNode(nodeId);
        }
      };

      this.nodesLayer.addChild(nc);
      this.nodeContainers.push(nc);
    }

    // ── HUD ──
    // Chapter title
    const titleStyle = new TextStyle({ ...TYPO.heading, fill: COLORS.mapTitle });
    const title = new Text({ text: this.chapter.name, style: titleStyle });
    title.anchor.set(0.5, 0);
    title.x = DESIGN_W / 2;
    title.y = MAP.chapterTitle.y;
    this.hudLayer.addChild(title);

    // Hint text
    const hintStyle = new TextStyle({ ...TYPO.body, fill: COLORS.mapHint });
    const currentNode = this.chapter.nodes.get(currentNodeId);
    const hintText = currentNode?.cleared
      ? '点击当前位置可重复挑战 · 点击相邻节点可前往'
      : '点击相邻节点前往 · 点击当前位置进入关卡';
    const hint = new Text({ text: hintText, style: hintStyle });
    hint.anchor.set(0.5, 0);
    hint.x = DESIGN_W / 2;
    hint.y = MAP.hintY;
    this.hudLayer.addChild(hint);
  }
}
