/**
 * Generic command system types — RPGMaker-style event command foundation.
 *
 * A "command" is a typed instruction (like an RPGMaker Event Command).
 * The CommandEngine dispatches individual commands to handlers.
 * The CommandInterpreter executes command lists sequentially with flow control.
 *
 * Generic over:
 * - TCommand: the command data shape (must have a `type: string` discriminator)
 * - TContext: dependencies injected at execution time
 */

/**
 * Flow control signal returned by command handlers.
 *
 * - `'continue'` — advance to the next command in the list
 * - `'exit'` — stop execution entirely (end encounter, enter battle, etc.)
 * - `'jump'` — stop and signal the caller to jump to a different command list
 *
 * This is deliberately minimal. Domain-specific semantics (e.g. "enter battle"
 * vs "end encounter") are encoded in the command data itself — the caller
 * inspects `InterpreterResult.stoppedBy` to decide what to do after `'exit'`.
 */
export type FlowSignal = 'continue' | 'exit' | 'jump';

/**
 * Result returned by CommandInterpreter after running a command list.
 *
 * @typeParam TCommand — the concrete command type
 */
export interface InterpreterResult<TCommand = unknown> {
  /** Why the interpreter stopped. */
  signal: FlowSignal;
  /**
   * The command that caused a non-continue signal.
   * Present when signal is `'exit'` or `'jump'`; undefined for `'continue'`.
   * The caller can inspect this to determine domain-specific next steps.
   */
  stoppedBy?: TCommand;
}

/**
 * A function that handles one command type.
 *
 * @typeParam TCommand — the command data shape
 * @typeParam TContext — dependencies injected at execution time
 */
export type CommandHandlerFn<TCommand, TContext> = (
  command: TCommand,
  context: TContext,
) => FlowSignal;
