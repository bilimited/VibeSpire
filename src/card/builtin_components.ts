import type { GameContext } from '../core/context';
import type { AnyGameEvent, DiscardSource } from '../events';
import type { CardInstance } from './instance';
import { CardZone } from './enums';
import { CardComponent } from './component';

/** Callback signature for component triggers. */
export type ComponentCallback = (ctx: GameContext, card: CardInstance) => void;

// ═══════════════════════════════════════════════════════════════
// 回合结束时在手牌中
// ═══════════════════════════════════════════════════════════════

export class TurnEndInHandComponent extends CardComponent {
  constructor(private callback: ComponentCallback) {
    super();
  }

  clone(): TurnEndInHandComponent {
    return new TurnEndInHandComponent(this.callback);
  }

  onEvent(ctx: GameContext, event: AnyGameEvent): void {
    if (
      event.type === 'turn_ended' &&
      this.owner?.owner &&
      event.character === this.owner.owner &&
      this.owner.zone === CardZone.HAND
    ) {
      this.callback(ctx, this.owner);
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// 抽到时触发
// ═══════════════════════════════════════════════════════════════

export class OnDrawnComponent extends CardComponent {
  constructor(private callback: ComponentCallback) {
    super();
  }

  clone(): OnDrawnComponent {
    return new OnDrawnComponent(this.callback);
  }

  onEvent(ctx: GameContext, event: AnyGameEvent): void {
    if (
      event.type === 'card_drawn' &&
      event.card === this.owner
    ) {
      this.callback(ctx, this.owner);
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// 被丢弃时触发
// ═══════════════════════════════════════════════════════════════

export class OnDiscardedComponent extends CardComponent {
  /**
   * @param callback 触发时执行的回调
   * @param source 可选，限定触发来源；不传则对所有来源触发
   */
  constructor(
    private callback: ComponentCallback,
    private source?: DiscardSource,
  ) {
    super();
  }

  clone(): OnDiscardedComponent {
    return new OnDiscardedComponent(this.callback, this.source);
  }

  onEvent(ctx: GameContext, event: AnyGameEvent): void {
    if (
      event.type === 'card_discarded' &&
      event.card === this.owner &&
      (this.source === undefined || event.discardSource === this.source)
    ) {
      this.callback(ctx, this.owner);
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// 被消耗时触发
// ═══════════════════════════════════════════════════════════════

export class OnExhaustedComponent extends CardComponent {
  constructor(private callback: ComponentCallback) {
    super();
  }

  clone(): OnExhaustedComponent {
    return new OnExhaustedComponent(this.callback);
  }

  onEvent(ctx: GameContext, event: AnyGameEvent): void {
    if (
      event.type === 'card_exhausted' &&
      event.card === this.owner
    ) {
      this.callback(ctx, this.owner);
    }
  }
}
