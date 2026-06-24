import type { LogSegment } from './log_types';

/** Plain text — no color. */
export function text(s: string): LogSegment {
  return { text: s };
}

/** Character name — white. */
export function name(s: string): LogSegment {
  return { text: s, color: '#ffffff' };
}

/** Damage/hp-loss number — red. */
export function damage(n: string | number): LogSegment {
  return { text: String(n), color: '#ff5555' };
}

/** Heal amount — green. */
export function heal(n: string | number): LogSegment {
  return { text: String(n), color: '#55ff55' };
}

/** Numeric value (block, energy) — gold. */
export function num(n: string | number): LogSegment {
  return { text: String(n), color: '#ffcc00' };
}

/** Power name — purple. */
export function powerName(s: string): LogSegment {
  return { text: s, color: '#cc88ff' };
}

/** System / meta text — dim gray. */
export function system(s: string): LogSegment {
  return { text: s, color: '#888899' };
}

/** Highlight / emphasis — orange. */
export function highlight(s: string): LogSegment {
  return { text: s, color: '#ffaa00' };
}
