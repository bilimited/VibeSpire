import chalk from 'chalk';
import * as readline from 'node:readline';
import { stdin, stdout } from 'node:process';

import { createDefaultMap } from './defaults.js';
import { getNeighbors } from './types.js';
import { resolveBattleConfig } from './battle_bridge.js';
import { BattleConsole } from '../console/battle_console.js';
import { BattleFactory } from '../battle/factory.js';
import { createEnemyRegistry, createCompanionRegistry } from '../data/index.js';

import type { GameMap, MapChapter, MapNode } from './types.js';

// ═══════════════════════════════════════════════════════════════
// 游戏主循环：地图游走 → 进入战斗 → 返回地图
// ═══════════════════════════════════════════════════════════════

function createReader(): { question: (query: string) => Promise<string>; close: () => void } {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  return {
    question: (query: string): Promise<string> =>
      new Promise((resolve) => rl.question(query, resolve)),
    close: () => rl.close(),
  };
}

export async function runGameLoop(): Promise<void> {
  const reader = createReader();
  const gameMap = createDefaultMap();
  const chapter = getCurrentChapter(gameMap);

  // 战斗工厂——创建一次，复用
  const enemyRegistry = createEnemyRegistry();
  const companionRegistry = createCompanionRegistry();
  const factory = new BattleFactory(enemyRegistry, companionRegistry);

  console.log(chalk.bold.cyan('\n══════ CCRPG 地图探险 ══════\n'));

  let running = true;
  while (running) {
    const currentNode = chapter.nodes.get(gameMap.currentNodeId);
    if (!currentNode) {
      console.log(chalk.red('错误：当前节点不存在'));
      break;
    }

    renderMap(chapter, gameMap.currentNodeId);

    if (currentNode.cleared) {
      console.log(chalk.dim(`  「${currentNode.name}」已通关。`));
    }

    const neighbors = getNeighbors(chapter, gameMap.currentNodeId);
    console.log(chalk.dim('\n  可前往的节点:'));

    for (let i = 0; i < neighbors.length; i++) {
      const n = chapter.nodes.get(neighbors[i]!);
      if (!n) continue;
      const status = n.cleared ? chalk.green(' [已通关]') : '';
      console.log(`  ${chalk.bold.white(`[${i + 1}]`)} ${n.name}${status}`);
    }

    const actionChoice = currentNode.cleared
      ? chalk.bold.white('[0]') + ' 退出'
      : chalk.bold.white('[0]') + ' 进入当前关卡  ' + chalk.bold.white('[e]') + ' 退出';

    console.log(`\n  ${actionChoice}`);

    const choice = (await reader.question(chalk.dim('  选择: '))).trim().toLowerCase();

    if (choice === 'e') {
      running = false;
      break;
    }

    if (choice === '0') {
      if (currentNode.cleared) {
        running = false;
        break;
      }
      // 进入当前节点战斗
      const result = await enterBattle(currentNode, factory);
      if (result === 'victory') {
        currentNode.cleared = true;
      }
      continue;
    }

    const idx = parseInt(choice) - 1;
    if (idx >= 0 && idx < neighbors.length) {
      gameMap.currentNodeId = neighbors[idx]!;
      continue;
    }

    console.log(chalk.red('  无效选择'));
  }

  console.log(chalk.dim('\n  感谢游玩！\n'));
  reader.close();
}

// ═══════════════════════════════════════════════════════════════
// 辅助
// ═══════════════════════════════════════════════════════════════

function getCurrentChapter(gameMap: GameMap): MapChapter {
  const ch = gameMap.chapters.get(gameMap.currentChapterId);
  if (!ch) throw new Error(`Chapter '${gameMap.currentChapterId}' not found`);
  return ch;
}

function renderMap(chapter: MapChapter, currentNodeId: string): void {
  console.clear();
  console.log(chalk.cyan('══════') + chalk.bold.cyan(` ${chapter.name} `) + chalk.cyan('══════\n'));

  const maxRow = chapter.edges.length > 0
    ? Math.max(...chapter.edges.map(e => Math.max(
        parseInt(e.from.split('_')[1] ?? '0'),
        parseInt(e.to.split('_')[1] ?? '0')
      )))
    : 0;

  // 简单按节点序号排列（未来可扩展为图形化渲染）
  for (let i = 1; i <= maxRow; i++) {
    const id = `node_${i}`;
    const node = chapter.nodes.get(id);
    if (!node) continue;

    const marker = id === currentNodeId ? chalk.bold.yellow('◆') : '○';
    const clearedMark = node.cleared ? chalk.green(' ✓') : '';
    const name = id === currentNodeId
      ? chalk.bold.white(node.name)
      : node.name;
    console.log(`  ${marker} ${name}${clearedMark}`);
  }
}

async function enterBattle(
  node: MapNode,
  factory: BattleFactory,
): Promise<'victory' | 'defeat'> {
  console.clear();
  console.log(chalk.bold.cyan(`\n  进入关卡: ${node.name}\n`));

  // 解析战斗配置（当前所有节点返回相同敌人）
  const config = resolveBattleConfig(node);

  const { ctx, engine } = factory.create(config);
  const battle = new BattleConsole(ctx, engine);
  const result = await battle.run();
  battle.close();

  return result as 'victory' | 'defeat';
}
