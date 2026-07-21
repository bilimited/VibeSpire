import { CardZone, CardType } from './card/enums';
import type { GameContext } from './core/context';
import type { Character } from './character/base';
import type { Player } from './character/player';
import type { CardInstance } from './card/instance';
import { createContinuePrompt, type PlayerPrompt, type ChoiceResult } from './core/prompt';
import type { Power } from './power/base';
import type { EffectContext } from './card/effect_context';
import { LogCategory, LogImportance } from './core/log_types';
import { text, name, damage as dmg, heal, num, powerName as pname } from './core/log_helpers';

import type { AnyGameEvent, DiscardSource } from './events';

// ── Base ────────────────────────────────────────────────

export abstract class GameAction {
  abstract execute(ctx: GameContext): void;

  /** PendingChoiceAction overrides this so ActionQueue can pause. */
  needsChoice(): boolean {
    return false;
  }
}

// ── Damage & Block ──────────────────────────────────────

export class DamageAction extends GameAction {
  constructor(
    public source: Character,
    public target: Character,
    public baseDamage: number,
    public damageType: string = 'attack',
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    let damage = this.baseDamage;

    for (const p of this.source.powers) {
      damage = p.modifyDamageDealt(ctx, damage);
    }
    for (const p of this.target.powers) {
      damage = p.modifyDamageTaken(ctx, damage);
    }
    damage = Math.max(0, damage);

    ctx.event_bus.publish({
      type: 'attack_started',
      source: this.source,
      target: this.target,
      damage,
    });

    const blocked = Math.min(this.target.block, damage);
    const actual = damage - blocked;
    this.target.block -= blocked;
    let hpLost = 0;

    if (actual > 0) {
      this.target.hp -= actual;
      hpLost = actual;
      ctx.event_bus.publish({
        type: 'damage_taken',
        target: this.target,
        amount: hpLost,
        damageType: this.damageType,
        blocked,
        remainingHp: this.target.hp,
        remainingBlock: this.target.block,
      });
      ctx.event_bus.publish({
        type: 'hp_lost',
        character: this.target,
        amount: hpLost,
        lossType: 'attack',
        remainingHp: this.target.hp,
      });
    }

    ctx.event_bus.publish({
      type: 'attacked',
      source: this.source,
      target: this.target,
      damageDealt: damage,
      blocked,
      hpLost,
      remainingHp: this.target.hp,
      remainingBlock: this.target.block,
    });

    if (!this.target.isAlive) {
      ctx.action_queue.pushFront(new KillAction(this.target, this.source));
    }

    const dmgSegments = [
      text('  ⚔️ '),
      name(this.source.name),
      text(' -> '),
      name(this.target.name),
      text(' '),
      dmg(damage),
      text(' 伤害'),
    ];
    if (blocked) {
      dmgSegments.push(text('（格挡 '), num(blocked), text('）'));
    }
    if (hpLost) {
      dmgSegments.push(text('，HP -'), dmg(hpLost));
    }
    ctx.log.entry(dmgSegments, LogCategory.COMBAT, LogImportance.HIGH);
  }
}

export class GainBlockAction extends GameAction {
  constructor(
    public target: Character,
    public amount: number,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    let amt = this.amount;
    for (const p of this.target.powers) {
      amt = p.modifyBlockGained(ctx, amt);
    }
    this.target.block += amt;

    ctx.event_bus.publish({
      type: 'block_gained',
      character: this.target,
      amount: amt,
      totalBlock: this.target.block,
    });

    ctx.log.entry(
      [text('  🛡️ '), name(this.target.name), text(' 获得 '), num(amt), text(' 格挡')],
      LogCategory.COMBAT,
      LogImportance.HIGH,
    );
  }
}

// ── Draw & Discard ──────────────────────────────────────

export class DrawCardsAction extends GameAction {
  constructor(
    public character: Character,
    public count: number,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    for (const p of this.character.powers) {
      if (!p.canDraw(ctx)) return;
    }

    let actual = this.count;
    for (const p of this.character.powers) {
      actual = p.modifyDrawCount(ctx, actual);
    }

    for (let i = 0; i < actual; i++) {
      if (this.character.drawPile.length === 0) {
        DrawCardsAction.reshuffle(this.character, ctx);
      }
      if (this.character.drawPile.length > 0) {
        const card = this.character.drawPile.pop()!;
        card.zone = CardZone.HAND;
        this.character.hand.push(card);
        ctx.event_bus.publish({
          type: 'card_drawn',
          card,
          character: this.character,
        });
      }
    }

    ctx.log(`  🀄 ${this.character.name} 抽了 ${actual} 张牌`);
  }

  private static reshuffle(character: Character, ctx: GameContext): void {
    if (character.discardPile.length === 0) return;
    character.drawPile.push(...character.discardPile);
    character.discardPile.length = 0;
    ctx.log(`  ♻️ ${character.name} 弃牌堆洗入抽牌堆`);
  }
}

export class DiscardCardAction extends GameAction {
  constructor(
    public card: CardInstance,
    public character: Character,
    public discardSource: DiscardSource = 'effect',
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    if(this.card.zone != CardZone.HAND)return; // 保险机制：只有手牌中的牌能被弃掉
    const idx = this.character.hand.indexOf(this.card);
    if (idx !== -1) this.character.hand.splice(idx, 1);
    this.card.zone = CardZone.DISCARD_PILE;
    this.character.discardPile.push(this.card);

    ctx.event_bus.publish({
      type: 'card_discarded',
      card: this.card,
      character: this.character,
      discardSource: this.discardSource,
    });

    ctx.log(`  🀄 ${this.character.name} 弃掉 ${this.card.name}`);
  }
}

export class MoveCardAction extends GameAction {
  constructor(
    public card: CardInstance,
    public fromZone: CardZone,
    public toZone: CardZone,
    public character: Character,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    this.character.moveCard(this.card, this.fromZone, this.toZone);

    ctx.event_bus.publish({
      type: 'card_moved',
      card: this.card,
      fromZone: this.fromZone,
      toZone: this.toZone,
      character: this.character,
    });

    ctx.log(`  ↔️ ${this.card.name}: ${this.fromZone} -> ${this.toZone}`);
  }
}

export class ExhaustCardAction extends GameAction {
  constructor(
    public card: CardInstance,
    public character: Character,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    const zones = [
      CardZone.HAND,
      CardZone.DRAW_PILE,
      CardZone.DISCARD_PILE,
      CardZone.LIMBO,
    ];
    for (const zone of zones) {
      const zoneList = this.character.getCardsInZone(zone);
      const idx = zoneList.indexOf(this.card);
      if (idx !== -1) {
        zoneList.splice(idx, 1);
        break;
      }
    }
    this.card.zone = CardZone.EXHAUST_PILE;
    this.character.exhaustPile.push(this.card);

    for (const comp of this.card.components) {
      comp.detach(ctx);
    }

    ctx.event_bus.publish({
      type: 'card_exhausted',
      card: this.card,
      character: this.character,
    });

    ctx.log(`  🔥 ${this.character.name} 消耗 ${this.card.name}`);
  }
}

// ── Remove Card ─────────────────────────────────────────

export class RemoveCardAction extends GameAction {
  constructor(
    public card: CardInstance,
    public character: Character,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    const zones = [
      CardZone.HAND,
      CardZone.DRAW_PILE,
      CardZone.DISCARD_PILE,
      CardZone.LIMBO,
    ];
    for (const zone of zones) {
      const zoneList = this.character.getCardsInZone(zone);
      const idx = zoneList.indexOf(this.card);
      if (idx !== -1) {
        zoneList.splice(idx, 1);
        break;
      }
    }
    this.card.zone = CardZone.REMOVED;
    this.character.removedPile.push(this.card);

    for (const comp of this.card.components) {
      comp.detach(ctx);
    }

    ctx.event_bus.publish({
      type: 'card_removed',
      card: this.card,
      character: this.character,
    });

    ctx.log(`  🚫 ${this.character.name} 移除 ${this.card.name}（本场战斗不再使用）`);
  }
}

// ── Power ───────────────────────────────────────────────

export class ApplyPowerAction extends GameAction {
  constructor(
    public target: Character,
    public power: Power,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    this.target.applyPower(this.power, ctx);

    ctx.event_bus.publish({
      type: 'power_applied',
      power: this.power,
      target: this.target,
    });

    ctx.log.entry(
      [text('  ✨ '), name(this.target.name), text(' 获得 '), pname(this.power.name), text(' x'), num(this.power.amount)],
      LogCategory.POWER,
      LogImportance.HIGH,
    );
  }
}

// ── Energy & HP ─────────────────────────────────────────

export class GainEnergyAction extends GameAction {
  constructor(
    public character: Character,
    public amount: number,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    this.character.energy += this.amount;

    ctx.event_bus.publish({
      type: 'energy_gained',
      character: this.character,
      amount: this.amount,
    });

    ctx.log.entry(
      [text('  ⚡ '), name(this.character.name), text(' 获得 '), num(this.amount), text(' 能量')],
      LogCategory.ENERGY,
      LogImportance.MEDIUM,
    );
  }
}

export class HealAction extends GameAction {
  constructor(
    public target: Character,
    public amount: number,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    const healed = Math.min(this.amount, this.target.maxHp - this.target.hp);
    this.target.hp += healed;

    ctx.log.entry(
      [text('  💚 '), name(this.target.name), text(' 回复 '), heal(healed), text(' 生命')],
      LogCategory.HEAL,
      LogImportance.HIGH,
    );
  }
}

export class IndirectDamageAction extends GameAction {
  constructor(
    public target: Character,
    public amount: number,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    const blocked = Math.min(this.target.block, this.amount);
    const actual = this.amount - blocked;
    this.target.block -= blocked;

    if (actual > 0) {
      this.target.hp -= actual;
      ctx.event_bus.publish({
        type: 'damage_taken',
        target: this.target,
        amount: actual,
        damageType: 'indirect',
        blocked,
        remainingHp: this.target.hp,
        remainingBlock: this.target.block,
      });
      ctx.event_bus.publish({
        type: 'hp_lost',
        character: this.target,
        amount: actual,
        lossType: 'indirect',
        remainingHp: this.target.hp,
      });
    }

    if (!this.target.isAlive) {
      ctx.action_queue.pushFront(new KillAction(this.target, null));
    }

    const indirectSegments = [
      text('  💥 '),
      name(this.target.name),
      text(' 受到 '),
      dmg(this.amount),
      text(' 点间接伤害'),
    ];
    if (blocked) {
      indirectSegments.push(text('（格挡 '), num(blocked), text('）'));
    }
    ctx.log.entry(indirectSegments, LogCategory.COMBAT, LogImportance.HIGH);
  }
}

export class LoseHpAction extends GameAction {
  constructor(
    public target: Character,
    public amount: number,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    this.target.hp -= this.amount;

    ctx.event_bus.publish({
      type: 'hp_lost',
      character: this.target,
      amount: this.amount,
      lossType: 'hp_loss',
      remainingHp: this.target.hp,
    });

    if (!this.target.isAlive) {
      ctx.action_queue.pushFront(new KillAction(this.target, null));
    }

    ctx.log.entry(
      [text('  💔 '), name(this.target.name), text(' 失去 '), dmg(this.amount), text(' 生命')],
      LogCategory.LOSE_HP,
      LogImportance.HIGH,
    );
  }
}

// ── Max HP ──────────────────────────────────────────────

export class ChangeMaxHpAction extends GameAction {
  constructor(
    public target: Character,
    /** Positive = increase max HP, negative = decrease. */
    public amount: number,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    const oldMax = this.target.maxHp;
    this.target.maxHp = Math.max(1, this.target.maxHp + this.amount);

    if (this.amount > 0) {
      // Increase: also raise current HP by the same amount
      this.target.hp += this.amount;
    } else if (this.target.hp > this.target.maxHp) {
      // Decrease: clamp current HP to new max
      this.target.hp = this.target.maxHp;
    }

    if (this.target.hp < 0) this.target.hp = 0;

    ctx.log.entry(
      [
        text('  📏 '),
        name(this.target.name),
        text(' 最大生命 '),
        text(this.amount > 0 ? '+' : ''),
        dmg(this.amount),
        text(` (${oldMax} → ${this.target.maxHp})`),
      ],
      LogCategory.HEAL,
      LogImportance.HIGH,
    );
  }
}

// ── Persistent Deck ─────────────────────────────────────

export class AddCardToDeckAction extends GameAction {
  constructor(
    public card: CardInstance,
    public player: Player,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    this.player.addCardToDeck(this.card);

    ctx.event_bus.publish({
      type: 'card_added',
      card: this.card,
      character: this.player,
      destinationZone: CardZone.DECK,
    });

    ctx.log(`  🀄 ${this.card.name} 被加入到 ${this.player.name} 的牌组`);
  }
}

export class RemoveCardFromDeckAction extends GameAction {
  constructor(
    public card: CardInstance,
    public player: Player,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    if (!this.player.removeCardFromDeck(this.card)) return;

    ctx.event_bus.publish({
      type: 'card_removed',
      card: this.card,
      character: this.player,
    });

    ctx.log(`  🚫 ${this.player.name} 从牌组中永久移除 ${this.card.name}`);
  }
}

// ── Battle Cards ────────────────────────────────────────

export class AddCardAction extends GameAction {
  constructor(
    public card: CardInstance,
    public character: Character,
    public destinationZone: CardZone,
  ) {
    super();
  }

  execute(ctx: GameContext): void { 
    if (this.destinationZone === CardZone.DECK) {
      throw new Error('Use AddCardToDeckAction for persistent deck changes');
    }
    this.card.owner = this.character;
    this.card.zone = this.destinationZone;
    const zoneList = this.character.getCardsInZone(this.destinationZone);
    zoneList.push(this.card);

    for (const comp of this.card.components) {
      if (!comp.eventHandler) {
        comp.attach(this.card, ctx);
      }
    }

    ctx.event_bus.publish({
      type: 'card_added',
      card: this.card,
      character: this.character,
      destinationZone: this.destinationZone,
    });

    ctx.log(
      `  🀄 ${this.card.name} 被加入到 ${this.character.name} 的${zoneLabel(this.destinationZone)}`,
    );
  }
}

function zoneLabel(zone: CardZone): string {
  switch (zone) {
    case CardZone.DECK: return '牌组';
    case CardZone.HAND: return '手牌';
    case CardZone.DRAW_PILE: return '抽牌堆';
    case CardZone.DISCARD_PILE: return '弃牌堆';
    default: return zone;
  }
}

// ── Kill ────────────────────────────────────────────────

export class KillAction extends GameAction {
  constructor(
    public target: Character,
    public killer: Character | null,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    ctx.event_bus.publish({
      type: 'enemy_killed',
      enemy: this.target,
      killer: this.killer,
    });

    ctx.log.entry(
      [text('  💀 '), name(this.target.name), text(' 被击败！')],
      LogCategory.COMBAT,
      LogImportance.HIGH,
    );
  }
}

// ── Play Card ───────────────────────────────────────────

export class PlayCardAction extends GameAction {
  constructor(
    public card: CardInstance,
    public source: Character,
    public target: Character | Character[] | null,
  ) {
    super();
  }

  execute(ctx: GameContext): void {
    // Pay energy (with power modifiers)
    let cost = this.card.currentCost;
    for (const p of this.source.powers) {
      cost = p.modifyCardCost(ctx, this.card, cost);
    }
    this.source.energy -= cost;

    // Move to LIMBO so effects like PendingChoice can't re-select this card
    this.source.moveCard(this.card, CardZone.HAND, CardZone.LIMBO);

    // Power hook: play count (e.g. Double Tap)
    let playCount = 1;
    for (const p of this.source.powers) {
      playCount = Math.max(playCount, p.modifyPlayCount(ctx, this.card));
    }

    // Execute effects
    for (let i = 0; i < playCount; i++) {
      const ec: EffectContext = {
        ctx,
        card: this.card,
        source: this.source,
        target: this.target,
      };
      for (const effect of this.card.effects) {
        if (effect.shouldExecute(ec)) {
          effect.execute(ec);
        }
      }
    }

    ctx.event_bus.publish({
      type: 'card_played',
      card: this.card,
      source: this.source,
      target: this.target,
    });

    // Card destination after play:
    // - Power cards: removed from combat (not exhausted, not discarded)
    // - Exhaust keyword or power-forced exhaust: goes to exhaust pile
    // - Otherwise: goes to discard pile
    let shouldExhaust = this.card.definition.exhaust;
    for (const p of this.source.powers) {
      if (p.shouldExhaustCard(ctx, this.card)) {
        shouldExhaust = true;
        break;
      }
    }

    if (this.card.definition.cardType === CardType.POWER) {
      ctx.action_queue.push(new RemoveCardAction(this.card, this.source));
    } else if (shouldExhaust) {
      ctx.action_queue.push(new ExhaustCardAction(this.card, this.source));
    } else {
      ctx.action_queue.push(
        new MoveCardAction(
          this.card,
          CardZone.LIMBO,
          CardZone.DISCARD_PILE,
          this.source,
        ),
      );
    }

    const playSegments = [
      text('  🀄 '),
      name(this.source.name),
      text(' 打出 '),
      name(this.card.name),
    ];
    if (cost > 0) {
      playSegments.push(text('（费用 '), num(cost), text('）'));
    }
    ctx.log.entry(playSegments, LogCategory.CARD_PLAY, LogImportance.MEDIUM);
  }
}

// ── Player Choice ───────────────────────────────────────

export class PendingChoiceAction extends GameAction {
  constructor(
    public prompt: PlayerPrompt,
    public callback: (result: ChoiceResult, ctx: GameContext) => GameAction[],
  ) {
    super();
  }

  needsChoice(): boolean {
    return true;
  }

  execute(_ctx: GameContext): void {
    // ActionQueue intercepts this via needsChoice() before execute().
    // If somehow called directly, silently ignore.
  }
}

/**
 * Pauses the ActionQueue to wait for the player to click "继续" (continue).
 * Used between enemy turns to avoid flooding the battle log.
 *
 * Reuses the same needsChoice() → resolvePendingChoices() pattern as
 * PendingChoiceAction, but the callback always returns no new actions.
 */
export class WaitForContinueAction extends GameAction {
  public prompt: PlayerPrompt;
  public callback: (result: ChoiceResult, ctx: GameContext) => GameAction[];

  constructor(source: Character, label?: string) {
    super();
    this.prompt = createContinuePrompt(source, label);
    this.callback = () => [];
  }

  needsChoice(): boolean {
    return true;
  }

  execute(_ctx: GameContext): void {
    // ActionQueue intercepts this via needsChoice() before execute().
  }
}
