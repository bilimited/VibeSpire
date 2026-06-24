import { PixiApp } from './PixiApp';
import { BattleScene } from './BattleScene';
import { EventBridge } from './EventBridge';

async function main(): Promise<void> {
  // 1. Initialize Pixi.js
  const pixiApp = new PixiApp();
  await pixiApp.init();

  // 2. Build the battle (engine + context)
  const { buildBattle } = await import('../console/battle_data');
  const { ctx, engine } = buildBattle();

  // 3. Create scene and wire context + engine
  const scene = new BattleScene();
  scene.setContext(ctx);
  scene.setEngine(engine);
  pixiApp.app.stage.addChild(scene.container);

  // 4. Bridge engine events → scene dirty flags
  new EventBridge(ctx, scene);

  // 5. Drive scene updates from Pixi ticker
  pixiApp.app.ticker.add(() => scene.update());

  // 6. Start the battle
  engine.start();

  // 7. Register keyboard hints
  console.log('%c[VibeSpire] %cReady — Click cards or press 1-9 to play, E to end turn',
    'color: #ffaa00; font-weight: bold', 'color: #aaa');
}

main().catch(console.error);
