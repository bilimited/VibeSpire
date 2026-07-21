/**
 * Built-in game command handlers — the concrete "Event Commands" of VibeSpire's
 * event system, modeled after RPGMaker's event command palette.
 *
 * Each command type maps to a handler that receives the command data + execution
 * context and returns a FlowSignal. The CommandInterpreter executes these
 * sequentially with flow control.
 *
 * Adding a new game command:
 *   1. Add an entry to the OutcomeType enum (src/data/encounters/definitions.ts)
 *   2. Add the handler implementation in `gameCommandHandlers` below
 */

import { OutcomeType } from '../../data/encounters/definitions';
import type { EncounterOutcome } from '../../data/encounters/definitions';
import type { CommandHandlerFn } from './types';
import type { GameContext } from '../context';
import type { CardRegistry } from '../../data/cards/registry';
import type { ItemRegistry } from '../../data/items';
import { HealAction, LoseHpAction, ChangeMaxHpAction, AddCardAction, PurgeCardAction } from '../../actions';
import { AddItemAction, RemoveItemAction } from '../../items/actions';
import { CardZone } from '../../card/enums';
import { CardInstance } from '../../card/instance';
import { ItemInstance, generateUid } from '../../items/instance';

// ═══════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════

/** Dependencies injected into each game command handler. */
export interface CommandContext {
  ctx: GameContext;
  cardRegistry: CardRegistry;
  itemRegistry: ItemRegistry;
}

/** Handler signature for a built-in game command. */
export type GameCommandHandler = CommandHandlerFn<EncounterOutcome, CommandContext>;

// ═══════════════════════════════════════════════════════════════
// Built-in command registry
// ═══════════════════════════════════════════════════════════════

export const gameCommandHandlers: Record<OutcomeType, GameCommandHandler> = {
  // ── HP commands ──

  [OutcomeType.HEAL]: (o, { ctx }) => {
    const p = ctx.player;
    const amount = o.value && o.value >= 999 ? p.maxHp - p.hp : (o.value ?? 0);
    if (amount > 0) {
      ctx.action_queue.push(new HealAction(p, amount));
      ctx.action_queue.runAll(ctx);
    }
    return 'continue';
  },

  [OutcomeType.DAMAGE]: (o, { ctx }) => {
    ctx.action_queue.push(new LoseHpAction(ctx.player, o.value ?? 0));
    ctx.action_queue.runAll(ctx);
    return 'continue';
  },

  [OutcomeType.INCREASE_MAX_HP]: (o, { ctx }) => {
    ctx.action_queue.push(new ChangeMaxHpAction(ctx.player, o.value ?? 0));
    ctx.action_queue.runAll(ctx);
    return 'continue';
  },

  [OutcomeType.DECREASE_MAX_HP]: (o, { ctx }) => {
    ctx.action_queue.push(new ChangeMaxHpAction(ctx.player, -(o.value ?? 0)));
    ctx.action_queue.runAll(ctx);
    return 'continue';
  },

  // ── Gold commands ──

  [OutcomeType.GAIN_GOLD]: (o, { ctx }) => {
    ctx.gold += o.value ?? 0;
    return 'continue';
  },

  [OutcomeType.LOSE_GOLD]: (o, { ctx }) => {
    ctx.gold = Math.max(0, ctx.gold - (o.value ?? 0));
    return 'continue';
  },

  // ── Card commands ──

  [OutcomeType.GAIN_CARD]: (o, { ctx, cardRegistry }) => {
    if (!o.cardId) return 'continue';
    const cardDef = cardRegistry.get(o.cardId);
    if (!cardDef) return 'continue';
    const card = new CardInstance(cardDef);
    ctx.action_queue.push(new AddCardAction(card, ctx.player, CardZone.DRAW_PILE));
    ctx.action_queue.runAll(ctx);
    return 'continue';
  },

  [OutcomeType.REMOVE_CARD]: (o, { ctx }) => {
    if (!o.cardId) return 'continue';
    const card = ctx.player.getPersistentCards().find(
      (candidate) => candidate.definition.cardId === o.cardId,
    );
    if (card) {
      ctx.action_queue.push(new PurgeCardAction(card, ctx.player));
      ctx.action_queue.runAll(ctx);
    }
    return 'continue';
  },

  // ── Item commands ──

  [OutcomeType.GAIN_ITEM]: (o, { ctx, itemRegistry }) => {
    if (!o.itemId) return 'continue';
    const def = itemRegistry.get(o.itemId);
    if (!def) return 'continue';
    const item = new ItemInstance(def, generateUid());
    ctx.action_queue.push(new AddItemAction(ctx.player, item));
    ctx.action_queue.runAll(ctx);
    return 'continue';
  },

  [OutcomeType.LOSE_ITEM]: (o, { ctx }) => {
    if (!o.itemId) return 'continue';
    const inv = ctx.player.inventory;
    for (const slot of inv.items) {
      if (slot && slot.definition.itemId === o.itemId) {
        ctx.action_queue.push(new RemoveItemAction(ctx.player, slot.uid, 'dropped'));
        ctx.action_queue.runAll(ctx);
        break;
      }
    }
    return 'continue';
  },

  // ── Flow control commands ──

  [OutcomeType.ADVANCE]: () => 'jump',

  [OutcomeType.END_ENCOUNTER]: () => 'exit',

  [OutcomeType.ENTER_BATTLE]: () => 'exit',
};
