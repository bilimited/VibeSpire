import { Graphics } from 'pixi.js';
import { COLORS } from '../colors';
import { MAP, MAP_NODE_POSITIONS } from '../../layout';
import type { MapEdge, MapChapter } from '../../../map/types';

/**
 * Renders edges between map nodes as lines.
 *
 * Reachable edges (from current node to a neighbor) use a warmer color
 * and slightly thicker line to guide the player.
 */
export function createEdgesGraphic(
  chapter: MapChapter,
  currentNodeId: string,
  neighborIds: ReadonlySet<string>,
): Graphics {
  const g = new Graphics();
  const neighborSet = new Set(neighborIds);

  for (const edge of chapter.edges) {
    const fromPos = MAP_NODE_POSITIONS[edge.from];
    const toPos = MAP_NODE_POSITIONS[edge.to];
    if (!fromPos || !toPos) continue;

    const isReachable =
      (edge.from === currentNodeId && neighborSet.has(edge.to)) ||
      (edge.to === currentNodeId && neighborSet.has(edge.from));

    const color = isReachable ? COLORS.mapEdge.reachable : COLORS.mapEdge.normal;
    const width = isReachable ? MAP.edge.reachableWidth : MAP.edge.width;
    const alpha = isReachable ? 0.7 : 0.3;

    g.moveTo(fromPos.x, fromPos.y)
     .lineTo(toPos.x, toPos.y)
     .stroke({ color, width, alpha });
  }

  return g;
}
