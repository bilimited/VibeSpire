import type { GameContext } from '../core/context';
import type { AnyGameEvent } from '../events';
import type { BattleScene } from './BattleScene';
import { BattlePresentationController } from './presentation/BattlePresentationController';

/**
 * Bridges the engine's EventBus to the Pixi.js UI layer.
 * Subscribes to all game events and marks the corresponding
 * dirty areas on the BattleScene for re-render.
 */
export class EventBridge {
  private ctx: GameContext;
  private scene: BattleScene;
  private handler: (event: AnyGameEvent) => void;
  private presentation: BattlePresentationController;

  constructor(ctx: GameContext, scene: BattleScene) {
    this.ctx = ctx;
    this.scene = scene;
    this.presentation = new BattlePresentationController(scene);
    this.handler = (event: AnyGameEvent) => this.onEvent(event);
    ctx.event_bus.subscribeAll(this.handler);
  }

  /** Unsubscribe from the EventBus. Call before discarding the EventBridge. */
  destroy(): void {
    this.ctx.event_bus.unsubscribeAll(this.handler);
    this.presentation.destroy();
  }

  private onEvent(event: AnyGameEvent): void {
    this.presentation.handle(event);
    switch (event.type) {
      // Card zone changes → hand + player stats may change
      case 'card_played':
      case 'card_added':
        this.scene.markDirty('player_stats');
        break;

      case 'card_drawn':
      case 'card_discarded':
      case 'card_exhausted':
      case 'card_moved':
      case 'card_removed':
        this.scene.markDirty('player_stats');
        break;

      // Combat events → stats + log
      case 'damage_taken':
        this.scene.markDirty('log');
        break;

      case 'attack_started':
      case 'hp_lost':
      case 'attacked':
        this.scene.markDirty('log');
        break;

      case 'block_gained':
        this.scene.markDirty('log');
        break;

      // Turn boundaries → everything
      case 'turn_started':
      case 'turn_ended':
        this.scene.markDirty('player_stats');
        this.scene.markDirty('enemy_stats');
        this.scene.markDirty('companion_stats');
        this.scene.markDirty('log');
        break;

      // Energy change
      case 'energy_gained':
        this.scene.markDirty('player_stats');
        break;

      // Power changes
      case 'power_applied':
      case 'power_removed':
        this.scene.markDirty('player_stats');
        this.scene.markDirty('enemy_stats');
        this.scene.markDirty('companion_stats');
        break;

      // Enemy death
      case 'enemy_killed':
        this.scene.markDirty('log');
        break;

      // Battle lifecycle
      case 'battle_started':
        this.scene.markDirty('player_stats');
        this.scene.markDirty('enemy_stats');
        this.scene.markDirty('companion_stats');
        this.scene.markDirty('hand');
        this.scene.markDirty('pile');
        this.scene.markDirty('inventory');
        break;

      case 'battle_ended':
        break;

      // Item events
      case 'item_acquired':
      case 'item_used':
      case 'item_removed':
      case 'inventory_full':
        this.scene.markDirty('player_stats');
        this.scene.markDirty('inventory');
        this.scene.markDirty('log');
        break;

      case 'item_equipped':
      case 'item_unequipped':
        this.scene.markDirty('player_stats');
        this.scene.markDirty('inventory');
        this.scene.markDirty('log');
        break;
    }
  }
}
