/**
 * CommandEngine — type-based command dispatch registry.
 *
 * Maps command type discriminators (string) to handler functions.
 * Fully generic over command shape, context, and flow signals.
 * Follows the same Map-based registry pattern as EventBus and data registries.
 *
 * Usage:
 *   const engine = new CommandEngine<MyCommand, MyContext>(myHandlers);
 *   const signal = engine.execute(command, context);
 *
 * @typeParam TCommand — command data, must have `type: string`
 * @typeParam TContext  — dependencies injected at execution time
 */

import type { CommandHandlerFn, FlowSignal } from './types';

export class CommandEngine<
  TCommand extends { type: string },
  TContext,
> {
  private handlers = new Map<
    TCommand['type'],
    CommandHandlerFn<TCommand, TContext>
  >();

  /**
   * @param initialHandlers — optional Record to bulk-register at construction.
   * Uses `any` for the command parameter to accept handler records typed against
   * a concrete command type while the engine is parameterized on the caller's type.
   */
  constructor(
    initialHandlers?: Record<string, CommandHandlerFn<any, TContext>>,
  ) {
    if (initialHandlers) {
      for (const [type, handler] of Object.entries(initialHandlers)) {
        this.handlers.set(type as TCommand['type'], handler);
      }
    }
  }

  /**
   * Register (or replace) a handler for a command type.
   */
  register(
    type: TCommand['type'],
    handler: CommandHandlerFn<TCommand, TContext>,
  ): void {
    this.handlers.set(type, handler);
  }

  /**
   * Execute a command by dispatching to its registered handler.
   *
   * Returns `undefined` when no handler is registered for the command type —
   * the caller should treat this as a no-op (default: continue).
   */
  execute(command: TCommand, context: TContext): FlowSignal | undefined {
    return this.handlers.get(command.type)?.(command, context);
  }

  /** Returns true if a handler is registered for the given type. */
  has(type: TCommand['type']): boolean {
    return this.handlers.has(type);
  }

  /** Remove the handler for a given command type. */
  remove(type: TCommand['type']): void {
    this.handlers.delete(type);
  }

  /** Number of registered handler types. */
  get size(): number {
    return this.handlers.size;
  }

  /** Remove all handlers. */
  clear(): void {
    this.handlers.clear();
  }
}
