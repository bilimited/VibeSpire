/**
 * Centralized layout constants for the battle UI.
 *
 * Every spatial value (position, size, gap, offset) lives here so that
 * adjusting the canvas resolution or resizing a component only requires
 * changes in a single file.
 *
 * All numeric dimensions and font sizes are exposed as lazy getters that
 * multiply a base value by the current UI_SCALE factor. Call {@link setUIScale}
 * before creating any UI components to enable mobile-friendly scaling.
 */

// ═══════════════════════════════════════════════════════════════
// UI Scale factor
// ═══════════════════════════════════════════════════════════════

let UI_SCALE = 1.0;

/** Set the global UI scale factor. Call BEFORE creating any UI components. */
export function setUIScale(v: number): void {
  UI_SCALE = v;
}

/** Read the current UI scale factor. */
export function getUIScale(): number {
  return UI_SCALE;
}

// ═══════════════════════════════════════════════════════════════
// Internal helper — lazy getter factory
// ═══════════════════════════════════════════════════════════════

/**
 * Wraps a record of raw design-time numbers into an object where every
 * property is a getter that returns `Math.round(base * UI_SCALE)`.
 *
 * Because getters are evaluated on every access, components always see
 * the current UI_SCALE regardless of import order.
 */
function scaled<T extends Record<string, number>>(
  base: T,
): { [K in keyof T]: number } {
  const result = {} as Record<keyof T, number>;
  for (const key of Object.keys(base) as (keyof T)[]) {
    const raw = base[key]!;
    Object.defineProperty(result, key, {
      get: () => Math.round(raw * UI_SCALE),
      enumerable: true,
      configurable: true,
    });
  }
  return result;
}

// ═══════════════════════════════════════════════════════════════
// Canvas (NOT scaled — logical resolution is fixed)
// ═══════════════════════════════════════════════════════════════

/** Logical (design) resolution. The Pixi canvas renders at this size;
 *  CSS scaling adapts it to the actual viewport. */
export const DESIGN_W = 1280;
export const DESIGN_H = 720;

// ═══════════════════════════════════════════════════════════════
// Global spacing
// ═══════════════════════════════════════════════════════════════

const MARGIN = 20;
const GAP = 12;

// ═══════════════════════════════════════════════════════════════
// Region positions
// ═══════════════════════════════════════════════════════════════

export const REGIONS = {
  /** Battle log panel — top-left corner */
  battleLog: {
    x: MARGIN,
    y: 45,
  },
  /** Enemy stat panels area (right of battle log).
   *  X shifts right when the battle log grows wider at higher UI_SCALE. */
  enemyArea: {
    get x() { return Math.round(MARGIN + 300 * UI_SCALE + 20); },
    y: 40,
  },
  /** Companion stat panels area (right of battle log, below enemies).
   *  Y shifts down when enemy panels grow taller at higher UI_SCALE. */
  companionArea: {
    get x() { return Math.round(MARGIN + 300 * UI_SCALE + 20); },
    get y() { return Math.round(40 + 140 * UI_SCALE + 70); },
  },
  /** Player stats (HP, block, energy, powers).
   *  Y shifts up when cards grow taller to maintain the gap. */
  playerStats: {
    x: MARGIN,
    get y() { return Math.round(450 - (170 * UI_SCALE - 170) / 2); },
  },
  /** Hand area (card strip).
   *  Y shifts up when cards grow taller to avoid excessive bottom clipping. */
  hand: {
    get y() { return Math.round(570 - (170 * UI_SCALE - 170) / 2); },
    /** Maximum pixel width the hand may occupy before cards overlap */
    get maxWidth() { return Math.round(900 * UI_SCALE); },
    /** Minimum card overlap when there's plenty of room */
    minOverlap: 20,
  },
  /** Pile viewer buttons — below the battle log.
   *  Y shifts down when the battle log grows taller at higher UI_SCALE. */
  pileButtons: {
    get y() { return Math.round(45 + 330 * UI_SCALE + 10); },
    /** Horizontal positions for the three pile buttons */
    x: {
      draw: MARGIN,          // 20
      discard: MARGIN + 95,  // 115
      exhaust: MARGIN + 190, // 210
    },
  },
};

// ═══════════════════════════════════════════════════════════════
// Component sizes
// ═══════════════════════════════════════════════════════════════

export const CARD = {
  ...scaled({ w: 120, h: 170 }),
  /** Corner radius of card background */
  get radius() { return Math.round(8 * UI_SCALE); },
  /** Cost badge */
  cost: scaled({ x: 16, y: 16, r: 13 }),
  /** Card name text anchor (relative to card top-center) */
  get nameY() { return Math.round(38 * UI_SCALE); },
  /** Description text anchor */
  get descY() { return Math.round(78 * UI_SCALE); },
  /** Separator line distance from card bottom */
  get sepFromBottom() { return Math.round(36 * UI_SCALE); },
  /** Type label offset below separator */
  get typeYOffset() { return Math.round(4 * UI_SCALE); },
  /** Keyword badges offset above separator */
  get keywordYOffset() { return Math.round(-14 * UI_SCALE); },
};

export const ENEMY_PANEL = scaled({
  w: 260,
  h: 140,
  /** Horizontal gap between consecutive enemy panels */
  gap: 290,
  /** Internal padding */
  padX: 10,
  padY: 8,
});

export const COMPANION_PANEL = scaled({
  w: 200,
  h: 110,
  /** Horizontal gap between consecutive companion panels */
  gap: 220,
  /** Internal padding */
  padX: 8,
  padY: 6,
});

export const PLAYER_STATS = {
  hpBar: scaled({ w: 220, h: 16, y: 22 }),
  blockBar: {
    ...scaled({ h: 10 }),
    /** block / maxVisual = bar fill ratio — gameplay cap, not scaled */
    maxVisual: 30,
  },
  energyOrb: scaled({ r: 7, gap: 20, startX: 38 }),
};

export const BATTLE_LOG = {
  ...scaled({ w: 300, h: 330, fontSize: 11, lineHeight: 14 }),
  /** Max visible lines (scrolls when exceeded) — count, not scaled */
  maxLines: 18,
  /** Number of turns back that entries remain partially visible — count, not scaled */
  maxTurnsBack: 5,
  /** Minimum opacity for very old entries — visual, not scaled */
  minAlpha: 0.15,
};

export const END_TURN_BTN = scaled({
  w: 130,
  h: 48,
  /** Offset from right edge of canvas */
  marginRight: 30,
  /** Offset from bottom edge of canvas */
  marginBottom: 12,
});

export const PILE_BTN = scaled({
  w: 90,
  h: 28,
  radius: 6,
});

export const CHOICE_MODAL = {
  ...scaled({ w: 660, h: 440, cardGap: 12 }),
  /** Cards per row in the grid — count, not scaled */
  cardsPerRow: 4,
};

export const PILE_VIEWER = {
  ...scaled({ w: 700, h: 500, radius: 10, cardGap: 14 }),
  /** Cards per row in the grid — count, not scaled */
  cardsPerRow: 5,
};

export const INV_BTN = scaled({
  w: 100,
  h: 28,
  radius: 6,
});

export const INV_PANEL = {
  ...scaled({ w: 520, h: 440 }),
};

// ═══════════════════════════════════════════════════════════════
// Position helper functions
// ═══════════════════════════════════════════════════════════════

/** X position for a button anchored to the right edge. */
export const rightEdgeX = (btnW: number): number => DESIGN_W - btnW - END_TURN_BTN.marginRight;

/** Y position for a button anchored to the bottom edge. */
export const bottomEdgeY = (btnH: number): number => DESIGN_H - btnH - END_TURN_BTN.marginBottom;

/** X that centers a rect of given width on the canvas. */
export const centerX = (w: number): number => (DESIGN_W - w) / 2;

/** Y that centers a rect of given height on the canvas. */
export const centerY = (h: number): number => (DESIGN_H - h) / 2;

/** Center point of the canvas. */
export const canvasCenter = { x: DESIGN_W / 2, y: DESIGN_H / 2 };

// ═══════════════════════════════════════════════════════════════
// Map screen layout
// ═══════════════════════════════════════════════════════════════

export const MAP = {
  node: {
    ...scaled({ radius: 32, hoverRadius: 34 }),
    /** Text offset below node center for name label */
    get nameOffsetY() { return Math.round(44 * UI_SCALE); },
    /** Text offset for cleared checkmark */
    get clearedOffsetY() { return Math.round(60 * UI_SCALE); },
  },
  edge: {
    ...scaled({ width: 2, reachableWidth: 3 }),
  },
  chapterTitle: {
    y: 30,
  },
  /** Map area offset from top */
  mapAreaY: 120,
  /** Hint text at bottom of screen */
  hintY: 670,
} as const;

/** Pre-computed node positions for the default 5-node map.
 *  Layout in canvas coordinates:
 *
 *        [1]
 *       /   \
 *     [2]   [3]
 *       \   / \
 *        [4]  [5]
 */
export const MAP_NODE_POSITIONS: Record<string, { x: number; y: number }> = {
  node_1: { x: 640, y: 170 },
  node_2: { x: 390, y: 340 },
  node_3: { x: 890, y: 340 },
  node_4: { x: 500, y: 510 },
  node_5: { x: 780, y: 510 },
};

// ═══════════════════════════════════════════════════════════════
// Visual constants (non-spatial)
// ═══════════════════════════════════════════════════════════════

export const OVERLAY_ALPHAS = {
  choice: 0.75,
  pileViewer: 0.7,
  gameOver: 0.8,
} as const;

export const HOVER = {
  /** Scale multiplier when a card is hovered */
  scale: 1.06,
  /** Y offset (pixels up) when a card is hovered */
  get liftY() { return Math.round(-15 * UI_SCALE); },
  /** Card opacity when unplayable (energy insufficient) */
  unplayableAlpha: 0.5,
};

// ═══════════════════════════════════════════════════════════════
// Typography presets
// ═══════════════════════════════════════════════════════════════

const FONT = 'Arial, sans-serif';

export const TYPO = {
  /** Full-size heading (Game Over screen) */
  heading: { get fontSize() { return Math.round(48 * UI_SCALE); }, fontFamily: FONT, fontWeight: 'bold' as const },
  /** Modal / section title */
  title: { get fontSize() { return Math.round(18 * UI_SCALE); }, fontFamily: FONT, fontWeight: 'bold' as const },
  /** Subtitle / secondary heading */
  subtitle: { get fontSize() { return Math.round(14 * UI_SCALE); }, fontFamily: FONT },
  /** Standard body text */
  body: { get fontSize() { return Math.round(12 * UI_SCALE); }, fontFamily: FONT },
  /** Small helper text */
  small: { get fontSize() { return Math.round(10 * UI_SCALE); }, fontFamily: FONT },
  /** Tiny badges / labels */
  tiny: { get fontSize() { return Math.round(8 * UI_SCALE); }, fontFamily: FONT },

  // Card-specific
  cardCost: { get fontSize() { return Math.round(16 * UI_SCALE); }, fontFamily: FONT, fontWeight: 'bold' as const },
  cardName: { get fontSize() { return Math.round(13 * UI_SCALE); }, fontFamily: FONT, fontWeight: 'bold' as const },
  cardDesc: { get fontSize() { return Math.round(10 * UI_SCALE); }, fontFamily: FONT },
  cardType: { get fontSize() { return Math.round(9 * UI_SCALE); }, fontFamily: FONT },
  cardKeywords: { get fontSize() { return Math.round(8 * UI_SCALE); }, fontFamily: FONT },

  // Character stats
  playerName: { get fontSize() { return Math.round(16 * UI_SCALE); }, fontFamily: FONT, fontWeight: 'bold' as const },
  enemyName: { get fontSize() { return Math.round(15 * UI_SCALE); }, fontFamily: FONT, fontWeight: 'bold' as const },
  statText: { get fontSize() { return Math.round(13 * UI_SCALE); }, fontFamily: FONT },
  statSmall: { get fontSize() { return Math.round(12 * UI_SCALE); }, fontFamily: FONT },

  // Buttons
  endTurnBtn: { get fontSize() { return Math.round(15 * UI_SCALE); }, fontFamily: FONT, fontWeight: 'bold' as const },
  pileBtn: { get fontSize() { return Math.round(12 * UI_SCALE); }, fontFamily: FONT, fontWeight: 'bold' as const },

  // Misc
  handEmpty: { get fontSize() { return Math.round(16 * UI_SCALE); }, fontFamily: FONT },
  battleLogEntry: { get fontSize() { return Math.round(11 * UI_SCALE); }, fontFamily: FONT },
  battleLogFilter: { get fontSize() { return Math.round(10 * UI_SCALE); }, fontFamily: FONT },
  targetHint: { get fontSize() { return Math.round(14 * UI_SCALE); }, fontFamily: FONT },
  powerText: { get fontSize() { return Math.round(11 * UI_SCALE); }, fontFamily: FONT },
  intentText: { get fontSize() { return Math.round(13 * UI_SCALE); }, fontFamily: FONT },
  deadLabel: { get fontSize() { return Math.round(12 * UI_SCALE); }, fontFamily: FONT },
  gameOverSub: { get fontSize() { return Math.round(20 * UI_SCALE); }, fontFamily: FONT },
  gameOverHint: { get fontSize() { return Math.round(14 * UI_SCALE); }, fontFamily: FONT },
};
