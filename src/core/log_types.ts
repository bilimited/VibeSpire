// ── Log Category ──────────────────────────────────────────

export enum LogCategory {
  COMBAT = 'combat',       // Damage, block, kill, indirect damage
  CARD_PLAY = 'card_play', // Playing a card from hand
  CARD_MOVE = 'card_move', // Draw, discard, exhaust, remove, add, reshuffle
  POWER = 'power',         // Power apply / remove
  ENERGY = 'energy',       // Energy gain / loss
  HEAL = 'heal',           // HP recovery
  LOSE_HP = 'lose_hp',     // HP loss (non-combat, e.g. sacrifice)
  TURN = 'turn',           // Turn start / end
  ITEM = 'item',           // Item use, equip, unequip, acquire, remove
  SYSTEM = 'system',       // Uncategorized / other
}

// ── Log Importance ────────────────────────────────────────

export enum LogImportance {
  HIGH = 3,   // Damage amounts, kills, major combat events
  MEDIUM = 2, // Card plays, buff/debuff applications, heals
  LOW = 1,    // Draw, discard, energy gain, reshuffle, turn boundaries
}

// ── Log Segment ───────────────────────────────────────────

export interface LogSegment {
  text: string;
  /** CSS hex color string, e.g. "#ff5555". Omit for default color. */
  color?: string;
}

// ── Log Entry ─────────────────────────────────────────────

export interface LogEntry {
  readonly id: number;
  readonly timestamp: number;       // Date.now() at creation
  readonly turnNumber: number;      // Snapshot from battle_state at creation
  readonly category: LogCategory;
  readonly importance: LogImportance;
  readonly segments: readonly LogSegment[];
  readonly plainText: string;       // segments.map(s => s.text).join('')
}

// ── Filter Options ────────────────────────────────────────

export interface LogFilterOptions {
  categories?: LogCategory[];
  minImportance?: LogImportance;
  sinceEntryId?: number;
  limit?: number;
}

// ── GameLogger ────────────────────────────────────────────

export interface GameLogger {
  // Callable: backward compatible. Creates a single-segment SYSTEM/LOW entry.
  (message: string): void;

  /** Structured entry with colored segments. */
  entry(segments: LogSegment[], category: LogCategory, importance?: LogImportance): void;

  /** All stored entries, newest last. */
  readonly entries: readonly LogEntry[];

  /** Subscribe to new entries. Returns unsubscribe function. */
  onEntry(callback: (entry: LogEntry) => void): () => void;

  /** Filtered read — used by UI for filtering/opacity. */
  getFiltered(options?: LogFilterOptions): LogEntry[];

  /** Reset for new battle. */
  clear(): void;
}
