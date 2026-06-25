export enum BattlePhase {
  NOT_STARTED = 'NOT_STARTED',
  PLAYER_TURN = 'PLAYER_TURN',
  COMPANION_TURN = 'COMPANION_TURN',
  ENEMY_TURN = 'ENEMY_TURN',
  VICTORY = 'VICTORY',
  DEFEAT = 'DEFEAT',
}

export class BattleState {
  phase: BattlePhase = BattlePhase.NOT_STARTED;
  turnNumber: number = 0;
  isBattleOver: boolean = false;

  get isPlayerTurn(): boolean {
    return this.phase === BattlePhase.PLAYER_TURN;
  }
}
