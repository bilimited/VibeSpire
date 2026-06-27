import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { COLORS } from '../colors';
import { MAP, TYPO } from '../../layout';
import type { MapNode } from '../../../map/types';

/** Status flags that determine how a node is rendered. */
export interface MapNodeVisualState {
  /** Is this the player's current position? */
  isCurrent: boolean;
  /** Is this an adjacent reachable node? */
  isNeighbor: boolean;
  /** Is this an empty node (battle/encounter was completed, type === EMPTY)? */
  isEmpty: boolean;
  /** Is this an encounter node (type === ENCOUNTER)? */
  isEncounter: boolean;
  /** Is the node being hovered? */
  isHovered: boolean;
}

/**
 * Creates a static map node graphic from a MapNode and its visual state.
 * Returns a Container that can be added to an interactive wrapper.
 */
export function createMapNodeGraphic(
  node: MapNode,
  state: MapNodeVisualState,
): Container {
  const c = new Container();
  const { radius } = MAP.node;

  // Determine colors based on state
  const borderColor = pickBorderColor(state);
  const fillColor = state.isEmpty
    ? COLORS.mapNode.cleared.fill
    : state.isEncounter
      ? COLORS.mapNode.encounter.fill
      : COLORS.mapNode.battle.fill;

  // Node circle
  const circle = new Graphics();
  circle.circle(0, 0, radius)
    .fill({ color: fillColor, alpha: 0.85 })
    .stroke({ color: borderColor, width: 2.5 });
  c.addChild(circle);

  // Current position indicator — diamond inside circle
  if (state.isCurrent) {
    const diamond = new Graphics();
    const d = radius * 0.45;
    diamond.moveTo(0, -d).lineTo(d, 0).lineTo(0, d).lineTo(-d, 0).closePath()
      .fill({ color: COLORS.mapNode.current.glow, alpha: 0.9 });
    c.addChild(diamond);
  }

  // Node name (below circle)
  const nameColor = state.isCurrent ? 0xffffff : COLORS.mapNodeName;
  const nameStyle = new TextStyle({ ...TYPO.small, fill: nameColor, fontWeight: state.isCurrent ? 'bold' : 'normal' });
  const name = new Text({ text: node.name, style: nameStyle });
  name.anchor.set(0.5, 0);
  name.x = 0;
  name.y = MAP.node.nameOffsetY;
  name.alpha = 0.85;
  c.addChild(name);

  // Encounter node marker — "?" below circle
  if (state.isEncounter && !state.isEmpty) {
    const qStyle = new TextStyle({ ...TYPO.subtitle, fill: COLORS.mapNode.encounter.border, fontWeight: 'bold' });
    const qMark = new Text({ text: '?', style: qStyle });
    qMark.anchor.set(0.5, 0);
    qMark.x = 0;
    qMark.y = MAP.node.clearedOffsetY;
    c.addChild(qMark);
  }

  // Empty node checkmark
  if (state.isEmpty) {
    const checkStyle = new TextStyle({ ...TYPO.subtitle, fill: COLORS.mapClearedCheck, fontWeight: 'bold' });
    const check = new Text({ text: '✓', style: checkStyle });
    check.anchor.set(0.5, 0);
    check.x = 0;
    check.y = MAP.node.clearedOffsetY;
    c.addChild(check);
  }

  return c;
}

function pickBorderColor(state: MapNodeVisualState): number {
  if (state.isCurrent)   return COLORS.mapNode.current.border;
  if (state.isHovered)   return COLORS.mapNode.hover.border;
  if (state.isNeighbor)  return COLORS.mapNode.neighbor.border;
  if (state.isEmpty)     return COLORS.mapNode.cleared.border;
  if (state.isEncounter) return COLORS.mapNode.encounter.border;
  return COLORS.mapNode.battle.border;
}
