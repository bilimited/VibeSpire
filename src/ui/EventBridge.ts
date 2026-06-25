import type { GameContext } from '../core/context';
import type { AnyGameEvent } from '../events';
import type { BattleScene } from './BattleScene';

/**
 * Bridges the engine's EventBus to the Pixi.js UI layer.
 * Subscribes to all game events and marks the corresponding
 * dirty areas on the BattleScene for re-render.
 */
export class EventBridge {
  private ctx: GameContext;
  private scene: BattleScene;

  constructor(ctx: GameContext, scene: BattleScene) {
    this.ctx = ctx;
    this.scene = scene;
    ctx.event_bus.subscribeAll((event: AnyGameEvent) => this.onEvent(event));
  }

  private onEvent(event: AnyGameEvent): void {
    switch (event.type) {
      // Card zone changes → hand + player stats may change
      case 'card_drawn':
      case 'card_discarded':
      case 'card_played':
      case 'card_exhausted':
      case 'card_moved':
      case 'card_added':
      case 'card_removed':
        this.scene.markDirty('hand');
        this.scene.markDirty('player_stats');
        this.scene.markDirty('pile');
        break;

      // Combat events → stats + log
      case 'attack_started':
      case 'attacked':
      case 'damage_taken':
      case 'hp_lost':
      case 'block_gained':
        this.scene.markDirty('enemy_stats');
        this.scene.markDirty('companion_stats');
        this.scene.markDirty('player_stats');
        this.scene.markDirty('log');
        break;

      // Turn boundaries → everything
      case 'turn_started':
      case 'turn_ended':
        this.scene.markDirty('player_stats');
        this.scene.markDirty('enemy_stats');
        this.scene.markDirty('companion_stats');
        this.scene.markDirty('hand');
        this.scene.markDirty('log');
        this.scene.markDirty('pile');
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
        this.scene.markDirty('enemy_stats');
        this.scene.markDirty('companion_stats');
        this.scene.markDirty('log');
        break;

      // Battle lifecycle
      case 'battle_started':
        this.scene.markDirty('player_stats');
        this.scene.markDirty('enemy_stats');
        this.scene.markDirty('companion_stats');
        this.scene.markDirty('hand');
        this.scene.markDirty('pile');
        break;

      case 'battle_ended':
        this.scene.markDirty('modal');
        break;
    }
  }
}
