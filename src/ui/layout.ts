/**
 * Centralized layout constants for the battle UI.
 *
 * Every spatial value (position, size, gap, offset) lives here so that
 * adjusting the canvas resolution or resizing a component only requires
 * changes in a single file.
 */

// ── Canvas ───────────────────────────────────────────────────

/** Logical (design) resolution. The Pixi canvas renders at this size;
 *  CSS scaling adapts it to the actual viewport. */
export const DESIGN_W = 1280;
export const DESIGN_H = 720;

// ── Global spacing ───────────────────────────────────────────

const MARGIN = 20;
const GAP = 12;

// ── Region positions ─────────────────────────────────────────
// Every top-level UI area has its anchor position defined here.

export const REGIONS = {
  /** Battle log panel — top-left corner */
  battleLog: {
    x: MARGIN,
    y: 45,
  },
  /** Enemy stat panels area (right of battle log) */
  enemyArea: {
    x: 340,
    y: 40,
  },
  /** Companion stat panels area (right of battle log, below enemies) */
  companionArea: {
    x: 340,
    y: 250,
  },
  /** Player stats (HP, block, energy, powers) */
  playerStats: {
    x: MARGIN,
    y: 450,
  },
  /** Hand area (card strip) */
  hand: {
    y: 570,
    /** Maximum pixel width the hand may occupy before cards overlap */
    maxWidth: 900,
    /** Minimum card overlap when there's plenty of room */
    minOverlap: 20,
  },
  /** Pile viewer buttons — below the battle log */
  pileButtons: {
    y: 385,
    /** Horizontal positions for the three pile buttons */
    x: {
      draw: MARGIN,          // 20
      discard: MARGIN + 95,  // 115
      exhaust: MARGIN + 190, // 210
    },
  },
} as const;

// ── Component sizes ──────────────────────────────────────────

export const CARD = {
  w: 120,
  h: 170,
  /** Corner radius of card background */
  radius: 8,
  /** Cost badge */
  cost: { x: 16, y: 16, r: 13 },
  /** Card name text anchor (relative to card top-center) */
  nameY: 38,
  /** Description text anchor */
  descY: 78,
  /** Separator line distance from card bottom */
  sepFromBottom: 36,
  /** Type label offset below separator */
  typeYOffset: 4,
  /** Keyword badges offset above separator */
  keywordYOffset: -14,
} as const;

export const ENEMY_PANEL = {
  w: 260,
  h: 140,
  /** Horizontal gap between consecutive enemy panels */
  gap: 290,
  /** Internal padding */
  padX: 10,
  padY: 8,
} as const;

export const COMPANION_PANEL = {
  w: 200,
  h: 110,
  /** Horizontal gap between consecutive companion panels */
  gap: 220,
  /** Internal padding */
  padX: 8,
  padY: 6,
} as const;

export const PLAYER_STATS = {
  hpBar: { w: 220, h: 16, y: 22 },
  blockBar: { h: 10, /** block / maxVisual = bar fill ratio */ maxVisual: 30 },
  energyOrb: { r: 7, gap: 20, startX: 38 },
} as const;

export const BATTLE_LOG = {
  w: 300,
  h: 330,
  /** Max visible lines (scrolls when exceeded) */
  maxLines: 18,
  fontSize: 11,
  lineHeight: 14,
  /** Number of turns back that entries remain partially visible */
  maxTurnsBack: 5,
  /** Minimum opacity for very old entries */
  minAlpha: 0.15,
} as const;

export const END_TURN_BTN = {
  w: 130,
  h: 48,
  /** Offset from right edge of canvas */
  marginRight: 30,
  /** Offset from bottom edge of canvas */
  marginBottom: 12,
} as const;

export const PILE_BTN = {
  w: 90,
  h: 28,
  radius: 6,
} as const;

export const CHOICE_MODAL = {
  w: 660,
  h: 440,
  cardsPerRow: 4,
  cardGap: 12,
} as const;

export const PILE_VIEWER = {
  w: 700,
  h: 500,
  radius: 10,
  cardsPerRow: 5,
  cardGap: 14,
} as const;

// ── Position helper functions ─────────────────────────────────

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

// ── Visual constants (non-spatial) ────────────────────────────

export const OVERLAY_ALPHAS = {
  choice: 0.75,
  pileViewer: 0.7,
  gameOver: 0.8,
} as const;

export const HOVER = {
  /** Scale multiplier when a card is hovered */
  scale: 1.06,
  /** Y offset (pixels up) when a card is hovered */
  liftY: -15,
  /** Card opacity when unplayable (energy insufficient) */
  unplayableAlpha: 0.5,
} as const;

// ── Typography presets ───────────────────────────────────────

const FONT = 'Arial, sans-serif';

export const TYPO = {
  /** Full-size heading (Game Over screen) */
  heading: { fontSize: 48, fontFamily: FONT, fontWeight: 'bold' as const },
  /** Modal / section title */
  title: { fontSize: 18, fontFamily: FONT, fontWeight: 'bold' as const },
  /** Subtitle / secondary heading */
  subtitle: { fontSize: 14, fontFamily: FONT },
  /** Standard body text */
  body: { fontSize: 12, fontFamily: FONT },
  /** Small helper text */
  small: { fontSize: 10, fontFamily: FONT },
  /** Tiny badges / labels */
  tiny: { fontSize: 8, fontFamily: FONT },

  // Card-specific
  cardCost: { fontSize: 16, fontFamily: FONT, fontWeight: 'bold' as const },
  cardName: { fontSize: 13, fontFamily: FONT, fontWeight: 'bold' as const },
  cardDesc: { fontSize: 10, fontFamily: FONT },
  cardType: { fontSize: 9, fontFamily: FONT },
  cardKeywords: { fontSize: 8, fontFamily: FONT },

  // Character stats
  playerName: { fontSize: 16, fontFamily: FONT, fontWeight: 'bold' as const },
  enemyName: { fontSize: 15, fontFamily: FONT, fontWeight: 'bold' as const },
  statText: { fontSize: 13, fontFamily: FONT },
  statSmall: { fontSize: 12, fontFamily: FONT },

  // Buttons
  endTurnBtn: { fontSize: 15, fontFamily: FONT, fontWeight: 'bold' as const },
  pileBtn: { fontSize: 12, fontFamily: FONT, fontWeight: 'bold' as const },

  // Misc
  handEmpty: { fontSize: 16, fontFamily: FONT },
  battleLogEntry: { fontSize: 11, fontFamily: FONT },
  battleLogFilter: { fontSize: 10, fontFamily: FONT },
  targetHint: { fontSize: 14, fontFamily: FONT },
  powerText: { fontSize: 11, fontFamily: FONT },
  intentText: { fontSize: 13, fontFamily: FONT },
  deadLabel: { fontSize: 12, fontFamily: FONT },
  gameOverSub: { fontSize: 20, fontFamily: FONT },
  gameOverHint: { fontSize: 14, fontFamily: FONT },
} as const;
