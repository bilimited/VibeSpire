import { Character } from './base';
import type { GameAction } from '../actions';
import type { GameContext } from '../core/context';

// ── Intent system ───────────────────────────────────────

/** Factory function for dynamic target resolution at turn time. */
export type ActionResolver = (ctx: GameContext, self: Character) => GameAction[];

export interface IntentDef {
  description: string;
  /** Pre-built actions (backward-compatible) or a resolver for dynamic targeting. */
  actions: GameAction[] | ActionResolver;
}

export class IntentPattern {
  private steps: IntentDef[];
  private index: number = 0;

  constructor(...steps: IntentDef[]) {
    if (steps.length === 0) {
      throw new Error('IntentPattern needs at least one IntentDef');
    }
    this.steps = steps;
  }

  get currentIndex(): number {
    return this.index;
  }

  /** Preview the next intent without advancing. */
  peekNext(): IntentDef {
    return this.steps[this.index]!;
  }

  /** Consume the current intent and advance the cycle. */
  advance(): IntentDef {
    const intent = this.steps[this.index]!;
    this.index = (this.index + 1) % this.steps.length;
    return intent;
  }

  reset(): void {
    this.index = 0;
  }
}

// ── Enemy ───────────────────────────────────────────────

export class Enemy extends Character {
  intentPattern: IntentPattern | null = null;
  currentIntent: IntentDef | null = null;
  nextIntent: IntentDef | null = null;

  constructor( 
    name: string,
    hp: number,
    maxHp: number,
    intentPattern?: IntentPattern,
    id?: string,
  ) {
    super(name, hp, maxHp, id);
    this.intentPattern = intentPattern ?? null;
  }

  /** Enemy turn: advance intent pattern, push all actions to the queue. */
  takeTurn(ctx: GameContext): void {
    this.onTurnStart(ctx);
    if (this.intentPattern) {
      this.currentIntent = this.intentPattern.advance();
      this.nextIntent = this.intentPattern.peekNext();
      const raw = this.currentIntent.actions;
      const actions = typeof raw === 'function' ? raw(ctx, this) : raw;
      for (const action of actions) {
        ctx.action_queue.push(action);
      }
    }
  }
}
