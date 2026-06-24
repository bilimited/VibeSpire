import type { AnyGameEvent } from '../events';

type EventHandler = (event: AnyGameEvent) => void;

export class EventBus {
  private handlers = new Map<string, EventHandler[]>();
  private globalHandlers: EventHandler[] = [];

  /** Subscribe to a specific event type. */
  subscribe<E extends AnyGameEvent>(
    eventType: E['type'],
    handler: (event: E) => void,
  ): void {
    const list = this.handlers.get(eventType) ?? [];
    list.push(handler as EventHandler);
    this.handlers.set(eventType, list);
  }

  /** Subscribe to ALL events (for reactive Power hooks, logging, etc.). */
  subscribeAll(handler: EventHandler): void {
    this.globalHandlers.push(handler);
  }

  /** Unsubscribe from a specific event type. */
  unsubscribe(eventType: string, handler: EventHandler): void {
    const list = this.handlers.get(eventType);
    if (list) {
      const idx = list.indexOf(handler);
      if (idx !== -1) list.splice(idx, 1);
    }
  }

  /** Unsubscribe from global events. */
  unsubscribeAll(handler: EventHandler): void {
    const idx = this.globalHandlers.indexOf(handler);
    if (idx !== -1) this.globalHandlers.splice(idx, 1);
  }

  /** Publish an event to all matching subscribers and global subscribers. */
  publish(event: AnyGameEvent): void {
    const list = this.handlers.get(event.type);
    if (list) {
      for (const handler of list) {
        handler(event);
      }
    }
    for (const handler of this.globalHandlers) {
      handler(event);
    }
  }
}
