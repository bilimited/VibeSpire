import type {
  GameLogger,
  LogEntry,
  LogSegment,
  LogCategory,
  LogImportance,
  LogFilterOptions,
} from './log_types';
import { LogCategory as LC, LogImportance as LI } from './log_types';

// ── Internals ─────────────────────────────────────────────

interface LoggerState {
  entries: LogEntry[];
  nextId: number;
  subscribers: Set<(entry: LogEntry) => void>;
  getTurnNumber: () => number;
}

const MAX_ENTRIES = 2000;
const TRIM_COUNT = 500;

// ── Factory ───────────────────────────────────────────────

export function createGameLogger(getTurnNumber: () => number): GameLogger {
  const state: LoggerState = {
    entries: [],
    nextId: 0,
    subscribers: new Set(),
    getTurnNumber,
  };

  const addEntry = (
    segments: LogSegment[],
    category: LogCategory,
    importance: LogImportance,
  ): void => {
    // Cap to prevent unbounded growth in long battles
    if (state.entries.length >= MAX_ENTRIES) {
      state.entries.splice(0, TRIM_COUNT);
    }

    const plainText = segments.map((s) => s.text).join('');
    const entry: LogEntry = {
      id: state.nextId++,
      timestamp: Date.now(),
      turnNumber: state.getTurnNumber(),
      category,
      importance,
      segments,
      plainText,
    };
    state.entries.push(entry);
    state.subscribers.forEach((cb) => {
      try {
        cb(entry);
      } catch {
        // Consumer error isolation — don't break other subscribers
      }
    });
  };

  // ── Build callable logger ─────────────────────────────

  const logger = ((message: string) => {
    addEntry([{ text: message }], LC.SYSTEM, LI.LOW);
  }) as GameLogger;

  logger.entry = (
    segments: LogSegment[],
    category: LogCategory,
    importance?: LogImportance,
  ) =>
    addEntry(segments, category, importance ?? LI.MEDIUM);

  logger.onEntry = (cb) => {
    state.subscribers.add(cb);
    return () => {
      state.subscribers.delete(cb);
    };
  };

  logger.getFiltered = (options?: LogFilterOptions): LogEntry[] => {
    let result = state.entries;
    if (options?.categories && options.categories.length > 0) {
      result = result.filter((e) => options.categories!.includes(e.category));
    }
    if (options?.minImportance !== undefined) {
      result = result.filter((e) => e.importance >= options.minImportance!);
    }
    if (options?.sinceEntryId !== undefined) {
      result = result.filter((e) => e.id > options.sinceEntryId!);
    }
    if (options?.limit !== undefined) {
      result = result.slice(-options.limit);
    }
    return result;
  };

  Object.defineProperty(logger, 'entries', {
    get: () => state.entries,
  });

  logger.clear = () => {
    state.entries.length = 0;
    state.nextId = 0;
  };

  return logger;
}
