import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './components/colors';
import { DESIGN_W, MAP, MAP_NODE_POSITIONS, TYPO } from './layout';
import { getNeighbors, MapNodeType } from '../map/types';
import { createEdgesGraphic } from './components/MapEdgeRenderer';
import { MapNodeContainer } from './components/MapNodeContainer';

import type { GameMap, MapChapter } from '../map/types';

// ═══════════════════════════════════════════════════════════════
// Party status types
// ═══════════════════════════════════════════════════════════════

export interface PartyInfoEntry {
  name: string;
  currentHp: number;
  maxHp: number;
}

export interface PartyInfo {
  player: PartyInfoEntry;
  companions: PartyInfoEntry[];
}

// ═══════════════════════════════════════════════════════════════
// Layout constants for party panel
// ═══════════════════════════════════════════════════════════════

const PARTY_PANEL = {
  x: 980,
  y: 22,
  /** Width of the entire panel */
  w: 280,
  /** HP bar dimensions */
  hpBar: { w: 190, h: 10 },
  /** Vertical gap between entries */
  entryGap: 48,
};

// ═══════════════════════════════════════════════════════════════
// MapScene
// ═══════════════════════════════════════════════════════════════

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
  private partyInfo: PartyInfo | null = null;

  /** Fired when the player clicks a reachable node to move there. */
  onMoveToNode: ((nodeId: string) => void) | null = null;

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

  /** Update party status display (player + companions HP / name). */
  setPartyInfo(info: PartyInfo): void {
    this.partyInfo = info;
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
        isEmpty: node.type === MapNodeType.EMPTY,
        isEncounter: node.type === MapNodeType.ENCOUNTER,
        isHovered: false,
      });

      nc.x = pos.x;
      nc.y = pos.y;

      nc.onClick = (nodeId) => {
        if (nodeId === currentNodeId) {
          // Clicking current node: no-op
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
    const hintText = currentNode?.type === MapNodeType.EMPTY
      ? '点击相邻节点前往'
      : '点击相邻节点前往 · 点击当前位置进入关卡';
    const hint = new Text({ text: hintText, style: hintStyle });
    hint.anchor.set(0.5, 0);
    hint.x = DESIGN_W / 2;
    hint.y = MAP.hintY;
    this.hudLayer.addChild(hint);

    // ── Party status (top-right) ──
    if (this.partyInfo) {
      this.renderPartyStatus();
    }
  }

  // ═══════════════════════════════════════════════════════════
  // Party status rendering
  // ═══════════════════════════════════════════════════════════

  private renderPartyStatus(): void {
    const info = this.partyInfo!;
    const entries: PartyInfoEntry[] = [info.player, ...info.companions];
    const { x, y, hpBar, entryGap, w } = PARTY_PANEL;

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i]!;
      const ey = y + i * entryGap;

      // Name
      const nameStyle = new TextStyle({ ...TYPO.subtitle, fill: COLORS.textPrimary });
      const nameText = new Text({ text: entry.name, style: nameStyle });
      nameText.x = x;
      nameText.y = ey;
      this.hudLayer.addChild(nameText);

      // HP text
      const hpTextStr = `${entry.currentHp} / ${entry.maxHp}`;
      const hpColor = entry.currentHp <= 0 ? COLORS.hpText : COLORS.textDim;
      const hpStyle = new TextStyle({ ...TYPO.small, fill: hpColor });
      const hpText = new Text({ text: hpTextStr, style: hpStyle });
      hpText.anchor.set(1, 0);
      hpText.x = x + w;
      hpText.y = ey;
      this.hudLayer.addChild(hpText);

      // HP bar background
      const barY = ey + 20;
      const barBg = new Graphics();
      barBg.rect(x, barY, hpBar.w, hpBar.h).fill({ color: COLORS.hpBarBg, alpha: 1 });
      this.hudLayer.addChild(barBg);

      // HP bar fill
      if (entry.currentHp > 0 && entry.maxHp > 0) {
        const ratio = Math.min(entry.currentHp / entry.maxHp, 1);
        const fillW = Math.round(hpBar.w * ratio);
        const barFill = new Graphics();
        barFill.rect(x, barY, fillW, hpBar.h).fill({ color: COLORS.hpBarFill, alpha: 1 });
        this.hudLayer.addChild(barFill);
      }

      // Separator line (between player and first companion)
      if (i === 0 && entries.length > 1) {
        const sepY = ey + 34;
        const sep = new Graphics();
        sep.rect(x, sepY, w, 1).fill({ color: COLORS.panelBorder, alpha: 1 });
        this.hudLayer.addChild(sep);
      }
    }
  }
}
