import type { ActionQueue } from './action_queue';
import type { EventBus } from './event_bus';
import type { Random } from './random';
import type { Player } from '../character/player';
import type { Enemy } from '../character/enemy';
import type { Companion } from '../character/companion';
import type { BattleState } from '../battle/state';
import type { GameLogger } from './log_types';

export interface GameContext {
  player: Player;
  companions: Companion[];
  enemies: Enemy[];
  gold: number;
  action_queue: ActionQueue;
  event_bus: EventBus;
  random: Random;
  battle_state: BattleState;
  log: GameLogger;
}
