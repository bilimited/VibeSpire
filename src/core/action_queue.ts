import type { GameAction } from '../actions';
import type { GameContext } from './context';
import type { PlayerPrompt, ChoiceResult } from './prompt';

export class ActionQueue {
  private queue: GameAction[] = [];
  private pendingPrompt: PlayerPrompt | null = null;
  private pendingCallback:
    | ((result: ChoiceResult, ctx: GameContext) => GameAction[])
    | null = null;

  push(action: GameAction): void {
    this.queue.push(action);
  }

  pushFront(action: GameAction): void {
    this.queue.unshift(action);
  }

  get isEmpty(): boolean {
    return this.queue.length === 0;
  }

  get hasPendingChoice(): boolean {
    return this.pendingPrompt !== null;
  }

  get currentPendingPrompt(): PlayerPrompt | null {
    return this.pendingPrompt;
  }

  /** Player made a choice — insert callback-produced actions and continue. */
  resolveChoice(result: ChoiceResult, ctx: GameContext): void {
    if (!this.pendingCallback) return;
    const actions = this.pendingCallback(result, ctx);
    // Insert in order at the front of the queue
    for (let i = actions.length - 1; i >= 0; i--) {
      this.pushFront(actions[i]!);
    }
    this.pendingPrompt = null;
    this.pendingCallback = null;
  }

  /** Discard the pending choice without resolving. */
  cancelPending(): void {
    this.pendingPrompt = null;
    this.pendingCallback = null;
  }

  /** Clear all queued actions and cancel any pending choice. */
  clear(): void {
    this.queue.length = 0;
    this.pendingPrompt = null;
    this.pendingCallback = null;
  }

  /**
   * Execute all queued actions in order.
   * When a PendingChoiceAction is encountered, execution pauses
   * and the caller must resolve the choice before calling runAll again.
   */
  runAll(ctx: GameContext): void {
    while (this.queue.length > 0) {
      const action = this.queue.shift()!;
      if (action.needsChoice()) {
        // PendingChoiceAction — save state and return control to caller
        const pending = action as GameAction & {
          prompt: PlayerPrompt;
          callback: (result: ChoiceResult, ctx: GameContext) => GameAction[];
        };
        this.pendingPrompt = pending.prompt;
        this.pendingCallback = pending.callback;
        return;
      }
      action.execute(ctx);
    }
  }
}
