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
  private handler: (event: AnyGameEvent) => void;

  constructor(ctx: GameContext, scene: BattleScene) {
    this.ctx = ctx;
    this.scene = scene;
    this.handler = (event: AnyGameEvent) => this.onEvent(event);
    ctx.event_bus.subscribeAll(this.handler);
  }

  /** Unsubscribe from the EventBus. Call before discarding the EventBridge. */
  destroy(): void {
    this.ctx.event_bus.unsubscribeAll(this.handler);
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
      case 'damage_taken':
        this.scene.markDirty('enemy_stats');
        this.scene.markDirty('companion_stats');
        this.scene.markDirty('player_stats');
        this.scene.markDirty('log');
        break;

      case 'hp_lost': {
        this.scene.markDirty('enemy_stats');
        this.scene.markDirty('companion_stats');
        this.scene.markDirty('player_stats');
        this.scene.markDirty('log');
        const pos = this.scene.getCharacterCenter(event.character);
        if (pos) {
          this.scene.floatingNumbers.spawnDamage(pos.x, pos.y, event.amount);
        }
        // Screen shake proportional to damage
        if (event.amount >= 6) {
          const shakeIntensity = Math.min(event.amount * 1.2, 16);
          const shakeDuration = Math.min(14 + Math.round(event.amount * 1.5), 35);
          this.scene.screenShake.trigger(shakeIntensity, shakeDuration);
        }
        break;
      }

      case 'block_gained': {
        this.scene.markDirty('enemy_stats');
        this.scene.markDirty('companion_stats');
        this.scene.markDirty('player_stats');
        this.scene.markDirty('log');
        const pos = this.scene.getCharacterCenter(event.character);
        if (pos) {
          this.scene.floatingNumbers.spawnBlock(pos.x, pos.y, event.amount);
        }
        break;
      }

      case 'attacked': {
        this.scene.markDirty('enemy_stats');
        this.scene.markDirty('companion_stats');
        this.scene.markDirty('player_stats');
        this.scene.markDirty('log');
        // Show "格挡!" indicator when damage is fully absorbed by block
        if (event.hpLost === 0 && event.damageDealt > 0) {
          const pos = this.scene.getCharacterCenter(event.target);
          if (pos) {
            this.scene.floatingNumbers.spawnBlocked(pos.x, pos.y);
          }
          // Light shake for fully-blocked hit
          this.scene.screenShake.trigger(5, 14);
        }
        break;
      }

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
        // Strong shake on kill
        this.scene.screenShake.trigger(14, 30);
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
        this.scene.markDirty('modal');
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
