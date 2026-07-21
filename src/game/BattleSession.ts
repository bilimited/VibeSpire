import type { Container } from 'pixi.js';
import { BattleEngine } from '../battle/engine';
import { BattleFactory } from '../battle/factory';
import type { GameContext } from '../core/context';
import type { AnyGameEvent } from '../events';
import { BattleScene } from '../ui/BattleScene';
import { EventBridge } from '../ui/EventBridge';

export type BattleOutcome = 'victory' | 'defeat';
export type BattleCompleteHandler = (outcome: BattleOutcome) => void;

/** Owns one battle's engine, scene, subscriptions, and cleanup lifecycle. */
export class BattleSession {
  private activeScene: BattleScene | null = null;
  private eventBridge: EventBridge | null = null;
  private battleEndHandler: ((event: AnyGameEvent) => void) | null = null;
  private completionTimer: ReturnType<typeof setTimeout> | null = null;
  private onComplete: BattleCompleteHandler | null = null;

  constructor(
    private readonly stage: Container,
    private readonly ctx: GameContext,
    private readonly engine: BattleEngine,
    private readonly factory: BattleFactory, 
  ) {}

  get isActive(): boolean {
    return this.activeScene !== null;
  }

  update(): void {
    this.activeScene?.update();
  }

  start(enemyIds: readonly string[], onComplete: BattleCompleteHandler): boolean {
    if (this.isActive) return false;

    this.factory.prepareBattle(this.ctx, { enemyIds });

    const scene = new BattleScene();
    scene.setContext(this.ctx);
    scene.setEngine(this.engine);

    this.onComplete = onComplete;
    this.battleEndHandler = (event) => {
      if (event.type !== 'battle_ended' || this.completionTimer !== null) return;
      this.completionTimer = setTimeout(() => this.finish(event.result), 1500);
    };
    this.ctx.event_bus.subscribeAll(this.battleEndHandler);

    this.eventBridge = new EventBridge(this.ctx, scene);
    this.activeScene = scene;
    this.stage.addChild(scene.container);
    this.engine.startBattle();
    return true;
  }

  private finish(outcome: BattleOutcome): void {
    const scene = this.activeScene;
    if (!scene) return;

    this.completionTimer = null;
    this.engine.endBattle(outcome);
    this.factory.cleanupBattle(this.ctx);

    this.eventBridge?.destroy();
    this.eventBridge = null;

    if (this.battleEndHandler) {
      this.ctx.event_bus.unsubscribeAll(this.battleEndHandler);
      this.battleEndHandler = null;
    }

    scene.destroy();
    this.activeScene = null;

    const callback = this.onComplete;
    this.onComplete = null;
    callback?.(outcome);
  }
}
