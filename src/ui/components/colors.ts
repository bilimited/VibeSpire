/** Shared color palette for the battle UI. */

export const COLORS = {
  bg: 0x0a0a0f,
  panelBg: 0x141428,
  panelBorder: 0x2a2a4a,

  hpBarBg: 0x330000,
  hpBarFill: 0xcc3333,
  hpText: 0xff6666,

  blockBarFill: 0x3388cc,
  blockText: 0x66aadd,

  energyFull: 0xffcc00,
  energyEmpty: 0x333333,

  textPrimary: 0xffffff,
  textDim: 0x888899,
  textGold: 0xffaa00,

  powerText: 0xcc88ff,

  // Card type colors (match console's cardTypeColor)
  card: {
    attack: { fill: 0x3a1515, border: 0xcc3333 },
    skill: { fill: 0x152a3a, border: 0x3388cc },
    power: { fill: 0x2a153a, border: 0x9933cc },
    status: { fill: 0x1a1a1a, border: 0x666666 },
    curse: { fill: 0x152015, border: 0x336633 },
  },

  button: {
    bg: 0x224466,
    hover: 0x336699,
    text: 0xffffff,
    disabled: 0x333333,
  },

  /** Gold highlight for the active character panel during pause. */
  highlightBorder: 0xffcc00,

  // Map nodes
  mapNode: {
    /** Battle node fill */
    battle: { fill: 0x1a1020, border: 0xcc4444 },
    /** Encounter node */
    encounter: { fill: 0x101a20, border: 0x44aacc },
    /** Cleared node */
    cleared: { fill: 0x101a10, border: 0x44aa44 },
    /** Current position indicator */
    current: { border: 0xffcc00, glow: 0xffcc00 },
    /** Reachable neighbor */
    neighbor: { border: 0xffaa44 },
    /** Hovered */
    hover: { border: 0xffffff },
  },
  // Map edges
  mapEdge: {
    normal: 0x2a2a4a,
    reachable: 0x665533,
  },
  // Map HUD
  mapTitle: 0xffcc00,
  mapHint: 0x888899,
  mapNodeName: 0xdddddd,
  mapClearedCheck: 0x44cc44,

  // Encounter scene
  encounter: {
    panel: { fill: 0x1a1a2e, border: 0x3a3a5a },
    title: 0xffcc00,
    text: 0xdddddd,
    choice: { fill: 0x222244, hover: 0x333366, text: 0xffffff, border: 0x3a3a5a },
  },
} as const;
