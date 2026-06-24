import type { GameContext } from '../core/context';
import type { AnyGameEvent } from '../events';
import type { CardInstance } from './instance';

export abstract class CardComponent {
  owner: CardInstance | null = null;
  eventHandler: ((event: AnyGameEvent) => void) | null = null;

  /** Create an independent copy of this component for a new CardInstance. */
  abstract clone(): CardComponent;

  /** Activate when the card enters play: bind owner, subscribe to events, fire onAttach. */
  attach(card: CardInstance, ctx: GameContext): void {
    this.owner = card;
    this.eventHandler = (event: AnyGameEvent) => this.onEvent(ctx, event);
    ctx.event_bus.subscribeAll(this.eventHandler);
    this.onAttach(ctx);
  }

  /** Deactivate when the card leaves play: fire onDetach, unsubscribe, clear state. */
  detach(ctx: GameContext): void {
    this.onDetach(ctx);
    if (this.eventHandler) {
      ctx.event_bus.unsubscribeAll(this.eventHandler);
      this.eventHandler = null;
    }
    this.owner = null;
  }

  onEvent(_ctx: GameContext, _event: AnyGameEvent): void {
    // Subclasses override as needed
  }

  onAttach(_ctx: GameContext): void {}
  onDetach(_ctx: GameContext): void {}
}
