import type { ActionQueue } from './action_queue';
import type { EventBus } from './event_bus';
import type { Random } from './random';
import type { Player } from '../character/player';
import type { Enemy } from '../character/enemy';
import type { BattleState } from '../battle/state';

export interface GameContext {
  player: Player;
  enemies: Enemy[];
  action_queue: ActionQueue;
  event_bus: EventBus;
  random: Random;
  battle_state: BattleState;
  log: (message: string) => void;
}
