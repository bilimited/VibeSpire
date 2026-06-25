/** 小关卡（节点）类型 */
export enum MapNodeType {
  BATTLE = 'BATTLE',
}

/** 地图上的一个节点（小关卡） */
export interface MapNode {
  readonly id: string;
  readonly type: MapNodeType;
  readonly name: string;
  /** 战斗 ID，用于查找对应的敌人配置（未来扩展） */
  readonly battleId: string;
  cleared: boolean;
}

/** 节点之间的连接边（无向） */
export interface MapEdge {
  readonly from: string; // MapNode.id
  readonly to: string;   // MapNode.id
}

/** 一个大关卡，包含若干节点和它们之间的连接 */
export interface MapChapter {
  readonly id: string;
  readonly name: string;
  nodes: ReadonlyMap<string, MapNode>;
  edges: readonly MapEdge[];
}

/** 整个地图状态：章节 + 玩家当前位置 */
export interface GameMap {
  chapters: ReadonlyMap<string, MapChapter>;
  currentChapterId: string;
  currentNodeId: string;
}

/** 获取某节点的所有相邻节点 id */
export function getNeighbors(chapter: MapChapter, nodeId: string): string[] {
  const neighbors: string[] = [];
  for (const edge of chapter.edges) {
    if (edge.from === nodeId) neighbors.push(edge.to);
    else if (edge.to === nodeId) neighbors.push(edge.from);
  }
  return neighbors;
}

/** 判断两个节点是否直接相连 */
export function areConnected(chapter: MapChapter, a: string, b: string): boolean {
  return chapter.edges.some(
    e => (e.from === a && e.to === b) || (e.from === b && e.to === a)
  );
}
