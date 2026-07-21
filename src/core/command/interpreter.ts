/**
 * CommandInterpreter — sequential command list executor with flow control.
 *
 * RPGMaker-style event interpreter: takes a list of commands, executes them
 * one by one through a CommandEngine, and handles flow control signals
 * (continue / exit / jump) internally. Returns an InterpreterResult telling
 * the caller why execution stopped and which command caused it.
 *
 * Usage:
 *   const interpreter = new CommandInterpreter(engine);
 *   const result = interpreter.run(commands, context);
 *   if (result.signal === 'jump') { ... }
 *
 * @typeParam TCommand — command data, must have `type: string`
 * @typeParam TContext  — dependencies injected at execution time
 */

import type { CommandHandlerFn, FlowSignal, InterpreterResult } from './types';
import { CommandEngine } from './engine';

export class CommandInterpreter<
  TCommand extends { type: string },
  TContext,
> {
  private engine: CommandEngine<TCommand, TContext>;

  constructor(
    engineOrHandlers: CommandEngine<TCommand, TContext> | Record<string, CommandHandlerFn<any, TContext>>,
  ) {
    if (engineOrHandlers instanceof CommandEngine) {
      this.engine = engineOrHandlers;
    } else {
      this.engine = new CommandEngine<TCommand, TContext>(engineOrHandlers);
    }
  }

  /**
   * Execute a command list sequentially.
   *
   * Each command is dispatched to the engine. Flow control:
   * - `'continue'` → advance to the next command
   * - `'exit'` → stop immediately, return result with stoppedBy
   * - `'jump'` → stop immediately, return result with stoppedBy
   * - no handler (`undefined`) → advance to next command (silent no-op)
   *
   * When all commands complete without interruption, returns `{ signal: 'continue' }`.
   */
  run(commands: readonly TCommand[], context: TContext): InterpreterResult<TCommand> {
    for (const cmd of commands) {
      const signal = this.engine.execute(cmd, context);
      if (signal === 'exit' || signal === 'jump') {
        return { signal, stoppedBy: cmd };
      }
      // 'continue' or undefined → next command
    }
    return { signal: 'continue' };
  }

  /** Access the underlying engine (for registration, inspection, etc.). */
  getEngine(): CommandEngine<TCommand, TContext> {
    return this.engine;
  }
}
