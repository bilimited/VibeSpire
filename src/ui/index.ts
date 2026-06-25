import { PixiApp } from './PixiApp';
import { GameDirector } from '../game/GameDirector';

async function main(): Promise<void> {
  const pixiApp = new PixiApp();
  await pixiApp.init();

  const director = new GameDirector(pixiApp);
  await director.start();
}

main().catch(console.error);
