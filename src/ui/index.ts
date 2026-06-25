import { PixiApp } from './PixiApp';
import { BattleScene } from './BattleScene';
import { EventBridge } from './EventBridge';
import { MapScene } from './MapScene';

import { createDefaultMap } from '../map/defaults';
import { resolveBattleConfig } from '../map/battle_bridge';
import { BattleFactory } from '../battle/factory';
import { createEnemyRegistry, createCompanionRegistry } from '../data/index';

import type { GameMap } from '../map/types';
import type { BattleScene as BattleSceneT } from './BattleScene';

async function main(): Promise<void> {
  // 1. Initialize Pixi.js
  const pixiApp = new PixiApp();
  await pixiApp.init();

  // 2. Create game map
  const gameMap = createDefaultMap();
  const chapter = gameMap.chapters.get(gameMap.currentChapterId);
  if (!chapter) throw new Error('Chapter not found');

  // 3. Create battle factory (reused for all fights)
  const enemyRegistry = createEnemyRegistry();
  const companionRegistry = createCompanionRegistry();
  const battleFactory = new BattleFactory(enemyRegistry, companionRegistry);

  // 4. Create map scene
  const mapScene = new MapScene();
  mapScene.setMap(gameMap);
  pixiApp.app.stage.addChild(mapScene.container);

  // Active battle scene (null when on map)
  let activeBattleScene: BattleSceneT | null = null;

  // 5. Tick: only drive battle scene when active
  pixiApp.app.ticker.add(() => {
    if (activeBattleScene) {
      activeBattleScene.update();
    }
  });

  // 6. Map → Battle transition
  function enterBattle(nodeId: string): void {
    const node = chapter!.nodes.get(nodeId);
    if (!node) return;

    const config = resolveBattleConfig(node);
    const { ctx, engine } = battleFactory.create(config);

    const battleScene = new BattleScene();
    battleScene.setContext(ctx);
    battleScene.setEngine(engine);

    // Hook battle end → return to map
    ctx.event_bus.subscribeAll((event) => {
      if (event.type === 'battle_ended') {
        // Delay one tick so GameOverScreen renders first
        setTimeout(() => {
          pixiApp.app.stage.removeChild(battleScene.container);
          activeBattleScene = null;

          // Update map state
          if (event.result === 'victory') {
            node.cleared = true;
            gameMap.currentNodeId = nodeId;
          }
          mapScene.container.visible = true;
          mapScene.refresh();
        }, 1500);
      }
    });

    new EventBridge(ctx, battleScene);

    mapScene.container.visible = false;
    pixiApp.app.stage.addChild(battleScene.container);
    activeBattleScene = battleScene;
    engine.start();
  }

  // 7. Map callbacks
  mapScene.onMoveToNode = (nodeId) => {
    gameMap.currentNodeId = nodeId;
    mapScene.refresh();
  };

  mapScene.onEnterNode = (nodeId) => {
    enterBattle(nodeId);
  };

  console.log(
    '%c[VibeSpire] %cMap ready — Click nodes to explore, click current ◆ to fight',
    'color: #ffaa00; font-weight: bold',
    'color: #aaa',
  );
}

main().catch(console.error);
