import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from './components/colors';
import { DESIGN_W, MAP, MAP_NODE_POSITIONS, TYPO } from './layout';
import { getNeighbors, MapNodeType } from '../map/types';
import { createEdgesGraphic } from './components/map/MapEdgeRenderer';
import { MapNodeContainer } from './components/map/MapNodeContainer';
import { SlotType } from '../items/definitions';
import type { SerializedInventory } from '../run/state';
import type { ItemRegistry } from '../items/registry';

import type { GameMap, MapChapter } from '../map/types';

// ═══════════════════════════════════════════════════════════════
// Party status types
// ═══════════════════════════════════════════════════════════════

export interface PartyInfoEntry {
  name: string;
  currentHp: number;
  maxHp: number;
  /** Buffs/debuffs currently on this character (name + amount). */
  powers: Array<{ name: string; amount: number }>;
}

export interface PartyInfo {
  player: PartyInfoEntry;
  companions: PartyInfoEntry[];
}

// ═══════════════════════════════════════════════════════════════
// Map inventory callbacks
// ═══════════════════════════════════════════════════════════════

export interface MapInventoryCallbacks {
  /** Equip an item from the inventory bag to an equipment slot. */
  onEquipItem: (itemUid: string) => void;
  /** Unequip an item from a slot back to the inventory bag. */
  onUnequipItem: (slot: SlotType) => void;
  /** Use a consumable item from the inventory bag. */
  onUseItem: (itemUid: string) => void;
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

/** Y position of the inventory button (below the party panel). */
const INV_BTN_Y = 22 + 2 * 48 + 40; // 2 entries max + HP bars

// ═══════════════════════════════════════════════════════════════
// MapScene
// ═══════════════════════════════════════════════════════════════

/**
 * Map exploration scene.
 *
 * Renders the current chapter as a node graph. The player clicks
 * reachable nodes to move, or clicks the current node to enter battle.
 *
 * Also displays a party status HUD and an inventory button (map mode:
 * full equip / unequip + consumable use).
 */
export class MapScene {
  readonly container: Container;
  private edgesLayer: Container;
  private nodesLayer: Container;
  private hudLayer: Container;
  private modalLayer: Container;

  private gameMap: GameMap | null = null;
  private chapter: MapChapter | null = null;
  private nodeContainers: MapNodeContainer[] = [];
  private partyInfo: PartyInfo | null = null;

  // Inventory (equipment management data — UI handled separately)
  private itemRegistry: ItemRegistry | null = null;
  private serializedInventory: SerializedInventory | null = null;
  private mapInventoryCallbacks: MapInventoryCallbacks | null = null;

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
    this.modalLayer = new Container();

    this.container.addChild(this.edgesLayer);
    this.container.addChild(this.nodesLayer);
    this.container.addChild(this.hudLayer);
    this.container.addChild(this.modalLayer);

    // Inventory management is battle-only; no map-level inventory UI.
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

  /** Provide the data needed for map-level inventory operations. */
  setInventoryContext(
    itemRegistry: ItemRegistry,
    serializedInventory: SerializedInventory,
    callbacks: MapInventoryCallbacks,
  ): void {
    this.itemRegistry = itemRegistry;
    this.serializedInventory = serializedInventory;
    this.mapInventoryCallbacks = callbacks;
    this.updateInventoryBadge();
  }

  /** Update inventory badge — trigger re-render of consumable panel. */
  updateInventoryBadge(): void {
    // Consumers may have changed; rebuild HUD to show updated items.
    if (this.serializedInventory && this.itemRegistry) {
      this.refresh();
    }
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

    // ── Consumable inventory ──
    if (this.serializedInventory && this.itemRegistry && this.mapInventoryCallbacks) {
      this.renderConsumablePanel();
    }
  }

  // ═══════════════════════════════════════════════════════════
  // Inventory — no map-level UI (items are battle-only)
  // ═══════════════════════════════════════════════════════════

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

      // Powers (buffs/debuffs)
      if (entry.powers.length > 0) {
        const powerY = barY + hpBar.h + 4;
        const powerNames = entry.powers
          .map((p) => (p.amount > 1 ? `${p.name} x${p.amount}` : p.name))
          .join('  ');
        const powerStyle = new TextStyle({ ...TYPO.small, fill: COLORS.powerText, fontSize: 10 });
        const powerText = new Text({ text: powerNames, style: powerStyle });
        powerText.x = x;
        powerText.y = powerY;
        this.hudLayer.addChild(powerText);
      }

      // Separator line (between player and first companion)
      if (i === 0 && entries.length > 1) {
        const sepY = ey + entryGap - 4;
        const sep = new Graphics();
        sep.rect(x, sepY, w, 1).fill({ color: COLORS.panelBorder, alpha: 1 });
        this.hudLayer.addChild(sep);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════
  // Consumable panel rendering
  // ═══════════════════════════════════════════════════════════

  private renderConsumablePanel(): void {
    const inv = this.serializedInventory!;
    const registry = this.itemRegistry!;
    const callbacks = this.mapInventoryCallbacks!;

    // Collect consumable items from bag
    const consumables: Array<{ uid: string; name: string; itemId: string }> = [];
    for (const slot of inv.items) {
      if (!slot) continue;
      const def = registry.get(slot.itemId);
      if (def && def.isConsumable) {
        consumables.push({ uid: slot.uid, name: def.name, itemId: slot.itemId });
      }
    }

    if (consumables.length === 0) return;

    const { x, w } = PARTY_PANEL;
    const startY = PARTY_PANEL.y + 2 * PARTY_PANEL.entryGap + 16; // Below party panel
    const rowH = 22;

    // Section title
    const titleStyle = new TextStyle({ ...TYPO.subtitle, fill: COLORS.textDim });
    const title = new Text({ text: '消耗品', style: titleStyle });
    title.x = x;
    title.y = startY;
    this.hudLayer.addChild(title);

    for (let i = 0; i < consumables.length; i++) {
      const item = consumables[i]!;
      const rowY = startY + 18 + i * rowH;

      // Item name
      const nameStyle = new TextStyle({ ...TYPO.small, fill: COLORS.textDim, fontSize: 11 });
      const nameText = new Text({ text: item.name, style: nameStyle });
      nameText.x = x + 6;
      nameText.y = rowY;
      this.hudLayer.addChild(nameText);

      // "使用" button
      const btnW = 36;
      const btnH = 16;
      const btnX = x + w - btnW;
      const btnY = rowY;

      const btnBg = new Graphics();
      btnBg.rect(0, 0, btnW, btnH).fill({ color: COLORS.hpBarFill, alpha: 0.7 });
      btnBg.rect(0, 0, btnW, btnH).stroke({ color: COLORS.textDim, width: 1, alpha: 0.5 });
      btnBg.x = btnX;
      btnBg.y = btnY;
      btnBg.eventMode = 'static';
      btnBg.cursor = 'pointer';

      const btnText = new Text({
        text: '使用',
        style: new TextStyle({ ...TYPO.small, fill: COLORS.textPrimary, fontSize: 10 }),
      });
      btnText.anchor.set(0.5, 0);
      btnText.x = btnX + btnW / 2;
      btnText.y = btnY + 1;

      // Capture uid for closure
      const uid = item.uid;
      btnBg.on('pointertap', () => {
        if (callbacks.onUseItem) {
          callbacks.onUseItem(uid);
        }
      });
      btnText.eventMode = 'static';
      btnText.cursor = 'pointer';
      btnText.on('pointertap', () => {
        if (callbacks.onUseItem) {
          callbacks.onUseItem(uid);
        }
      });

      this.hudLayer.addChild(btnBg);
      this.hudLayer.addChild(btnText);
    }
  }
}
