import type { Character } from './character/base';
import type { CardInstance } from './card/instance';
import type { CardZone } from './card/enums';
import type { Power } from './power/base';
import type { ItemInstance, EquippableItemInstance } from './items/instance';
import type { SlotType } from './items/definitions';

// ── Base ─────────────────────────────────────────────────

export interface GameEvent {
  readonly type: string;
}

// ── Card events ──────────────────────────────────────────

export interface CardDrawnEvent extends GameEvent {
  readonly type: 'card_drawn';
  readonly card: CardInstance;
  readonly character: Character;
}

export type DiscardSource = 'turn_end' | 'effect';

export interface CardDiscardedEvent extends GameEvent {
  readonly type: 'card_discarded';
  readonly card: CardInstance;
  readonly character: Character;
  readonly discardSource: DiscardSource;
}

export interface CardExhaustedEvent extends GameEvent {
  readonly type: 'card_exhausted';
  readonly card: CardInstance;
  readonly character: Character;
}

export interface CardRemovedEvent extends GameEvent {
  readonly type: 'card_removed';
  readonly card: CardInstance;
  readonly character: Character;
}

export interface CardAddedEvent extends GameEvent {
  readonly type: 'card_added';
  readonly card: CardInstance;
  readonly character: Character;
  readonly destinationZone: CardZone;
}

export interface CardMovedEvent extends GameEvent {
  readonly type: 'card_moved';
  readonly card: CardInstance;
  readonly fromZone: CardZone;
  readonly toZone: CardZone;
  readonly character: Character;
}

export interface CardPlayedEvent extends GameEvent {
  readonly type: 'card_played';
  readonly card: CardInstance;
  readonly source: Character;
  readonly target: Character | Character[] | null;
}

// ── Combat events ────────────────────────────────────────

export interface AttackStartedEvent extends GameEvent {
  readonly type: 'attack_started';
  readonly source: Character;
  readonly target: Character;
  readonly damage: number;
}

export interface AttackedEvent extends GameEvent {
  readonly type: 'attacked';
  readonly source: Character;
  readonly target: Character;
  readonly damageDealt: number;
  readonly blocked: number;
  readonly hpLost: number;
}

export interface DamageTakenEvent extends GameEvent {
  readonly type: 'damage_taken';
  readonly target: Character;
  readonly amount: number;
  readonly damageType: string;
}

export interface HpLostEvent extends GameEvent {
  readonly type: 'hp_lost';
  readonly character: Character;
  readonly amount: number;
}

export interface EnemyKilledEvent extends GameEvent {
  readonly type: 'enemy_killed';
  readonly enemy: Character;
  readonly killer: Character | null;
}

// ── Power events ─────────────────────────────────────────

export interface PowerAppliedEvent extends GameEvent {
  readonly type: 'power_applied';
  readonly power: Power;
  readonly target: Character;
}

export interface PowerRemovedEvent extends GameEvent {
  readonly type: 'power_removed';
  readonly power: Power;
  readonly target: Character;
  readonly reason: string;
}

// ── Turn events ──────────────────────────────────────────

export interface TurnStartedEvent extends GameEvent {
  readonly type: 'turn_started';
  readonly turnNumber: number;
  readonly character: Character;
}

export interface TurnEndedEvent extends GameEvent {
  readonly type: 'turn_ended';
  readonly turnNumber: number;
  readonly character: Character;
}

// ── Battle events ────────────────────────────────────────

export interface BattleStartedEvent extends GameEvent {
  readonly type: 'battle_started';
}

export interface BattleEndedEvent extends GameEvent {
  readonly type: 'battle_ended';
  readonly result: 'victory' | 'defeat';
}

// ── Resource events ──────────────────────────────────────

export interface EnergyGainedEvent extends GameEvent {
  readonly type: 'energy_gained';
  readonly character: Character;
  readonly amount: number;
}

export interface BlockGainedEvent extends GameEvent {
  readonly type: 'block_gained';
  readonly character: Character;
  readonly amount: number;
}

// ── Item events ───────────────────────────────────────────

export interface ItemAcquiredEvent extends GameEvent {
  readonly type: 'item_acquired';
  readonly item: ItemInstance;
  readonly character: Character;
}

export interface ItemUsedEvent extends GameEvent {
  readonly type: 'item_used';
  readonly item: ItemInstance;
  readonly character: Character;
}

export interface ItemEquippedEvent extends GameEvent {
  readonly type: 'item_equipped';
  readonly item: EquippableItemInstance;
  readonly character: Character;
  readonly slot: SlotType;
}

export interface ItemUnequippedEvent extends GameEvent {
  readonly type: 'item_unequipped';
  readonly item: EquippableItemInstance;
  readonly character: Character;
  readonly slot: SlotType;
}

export interface ItemRemovedEvent extends GameEvent {
  readonly type: 'item_removed';
  readonly item: ItemInstance;
  readonly character: Character;
  readonly reason: 'consumed' | 'broken' | 'dropped';
}

export interface ItemDurabilityChangedEvent extends GameEvent {
  readonly type: 'item_durability_changed';
  readonly item: EquippableItemInstance;
  readonly character: Character;
  readonly oldDurability: number;
  readonly newDurability: number;
}

export interface InventoryFullEvent extends GameEvent {
  readonly type: 'inventory_full';
  readonly item: ItemInstance;
  readonly character: Character;
}

// ── Discriminated union ──────────────────────────────────

export type AnyGameEvent =
  | CardAddedEvent
  | CardDrawnEvent
  | CardDiscardedEvent
  | CardExhaustedEvent
  | CardRemovedEvent
  | CardMovedEvent
  | CardPlayedEvent
  | AttackStartedEvent
  | AttackedEvent
  | DamageTakenEvent
  | HpLostEvent
  | EnemyKilledEvent
  | PowerAppliedEvent
  | PowerRemovedEvent
  | TurnStartedEvent
  | TurnEndedEvent
  | BattleStartedEvent
  | BattleEndedEvent
  | EnergyGainedEvent
  | BlockGainedEvent
  | ItemAcquiredEvent
  | ItemUsedEvent
  | ItemEquippedEvent
  | ItemUnequippedEvent
  | ItemRemovedEvent
  | ItemDurabilityChangedEvent
  | InventoryFullEvent;
