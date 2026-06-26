import { type GameMap, MapNodeType, type MapNode, type MapEdge, type MapChapter } from './types.js';

/** 创建一个初始地图（只有一个大关卡，若干战斗节点网状连接） */
export function createDefaultMap(): GameMap {
  const chapter1 = createChapter1();
  return {
    chapters: new Map([[chapter1.id, chapter1]]),
    currentChapterId: chapter1.id,
    currentNodeId: 'node_1', // 玩家起始节点
  };
}

function createChapter1(): MapChapter {
  const nodes = new Map<string, MapNode>();
  const nodeDefs: Omit<MapNode, 'visited'>[] = [
    { id: 'node_1', type: MapNodeType.BATTLE,     name: '起点之森',   battleId: 'default', levelRange: { min: 1, max: 1 } },
    { id: 'node_2', type: MapNodeType.BATTLE,     name: '暗影小径',   battleId: 'default', levelRange: { min: 1, max: 2 } },
    { id: 'node_3', type: MapNodeType.ENCOUNTER,  name: '神秘祭坛',   battleId: '',         encounterId: 'mysterious_altar' },
    { id: 'node_4', type: MapNodeType.BATTLE,     name: '废弃矿坑',   battleId: 'default', levelRange: { min: 2, max: 3 } },
    { id: 'node_5', type: MapNodeType.ENCOUNTER,  name: '古老喷泉',   battleId: '',         encounterId: 'ancient_fountain' },
  ];
  for (const def of nodeDefs) {
    nodes.set(def.id, { ...def, visited: false });
  }

  const edges: MapEdge[] = [
    { from: 'node_1', to: 'node_2' },
    { from: 'node_1', to: 'node_3' },
    { from: 'node_2', to: 'node_4' },
    { from: 'node_3', to: 'node_4' },
    { from: 'node_3', to: 'node_5' },
    { from: 'node_4', to: 'node_5' },
  ];

  return {
    id: 'chapter_1',
    name: '第一章：迷雾森林',
    nodes,
    edges,
  };
}
