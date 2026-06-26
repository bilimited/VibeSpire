/**
 * 遭遇（Encounter）定义 —— 地图上的非战斗事件节点。
 *
 * 遭遇由多个阶段（Stage）组成，每个阶段有描述文本和若干选项。
 * 选项可以带有条件（金币、生命值、拥有卡牌等），选择后触发不同的
 * 结果（治疗、伤害、获得卡牌、进入战斗等）。
 */

// ═══════════════════════════════════════════════════════════════
// 条件类型
// ═══════════════════════════════════════════════════════════════

export enum ConditionType {
  HP_ABOVE = 'hp_above',
  HP_BELOW = 'hp_below',
  GOLD_ABOVE = 'gold_above',
  HAS_CARD = 'has_card',
  HAS_ITEM = 'has_item',
  ALWAYS = 'always',
}

export interface EncounterCondition {
  readonly type: ConditionType;
  readonly value?: number;
  readonly cardId?: string;
  readonly itemId?: string;
}

// ═══════════════════════════════════════════════════════════════
// 结果类型
// ═══════════════════════════════════════════════════════════════

export enum OutcomeType {
  HEAL = 'heal',
  DAMAGE = 'damage',
  GAIN_GOLD = 'gain_gold',
  LOSE_GOLD = 'lose_gold',
  GAIN_CARD = 'gain_card',
  REMOVE_CARD = 'remove_card',
  UPGRADE_CARD = 'upgrade_card',
  INCREASE_MAX_HP = 'increase_max_hp',
  DECREASE_MAX_HP = 'decrease_max_hp',
  GAIN_ITEM = 'gain_item',
  LOSE_ITEM = 'lose_item',
  ADVANCE = 'advance',
  END_ENCOUNTER = 'end_encounter',
  ENTER_BATTLE = 'enter_battle',
}

export interface EncounterOutcome {
  readonly type: OutcomeType;
  readonly value?: number;
  readonly cardId?: string;
  readonly upgraded?: boolean;
  /** For GAIN_ITEM / LOSE_ITEM: item ID from ItemRegistry */
  readonly itemId?: string;
  /** For ADVANCE: which stage to jump to */
  readonly targetStageId?: string;
  /** For ENTER_BATTLE: enemy IDs for the custom encounter */
  readonly enemyIds?: readonly string[];
  /** For ENTER_BATTLE: display name */
  readonly battleName?: string;
}

// ═══════════════════════════════════════════════════════════════
// 遭遇结构
// ═══════════════════════════════════════════════════════════════

export interface EncounterChoice {
  readonly id: string;
  readonly text: string;
  readonly condition?: EncounterCondition;
  readonly outcomes: readonly EncounterOutcome[];
}

export interface EncounterStage {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly choices: readonly EncounterChoice[];
}

export interface EncounterDef {
  readonly encounterId: string;
  readonly name: string;
  readonly startStageId: string;
  readonly stages: ReadonlyMap<string, EncounterStage>;
}

// ═══════════════════════════════════════════════════════════════
// 辅助：从 EncounterStage 数组构建 Map
// ═══════════════════════════════════════════════════════════════

function stageMap(...stages: EncounterStage[]): Map<string, EncounterStage> {
  return new Map(stages.map((s) => [s.id, s]));
}

// ═══════════════════════════════════════════════════════════════
// 遭遇 1：神秘祭坛
// ═══════════════════════════════════════════════════════════════

export const MYSTERIOUS_ALTAR: EncounterDef = {
  encounterId: 'mysterious_altar',
  name: '神秘祭坛',
  startStageId: 'altar_main',
  stages: stageMap({
    id: 'altar_main',
    title: '神秘祭坛',
    text: '你发现一座散发着诡异光芒的古老祭坛。\n上面刻着古老的符文，似乎蕴含着强大的力量。',
    choices: [
      {
        id: 'altar_pray',
        text: '祈祷 — 恢复 15 点生命，但失去 20 金币',
        condition: { type: ConditionType.GOLD_ABOVE, value: 20 },
        outcomes: [
          { type: OutcomeType.HEAL, value: 15 },
          { type: OutcomeType.LOSE_GOLD, value: 20 },
          { type: OutcomeType.END_ENCOUNTER },
        ],
      },
      {
        id: 'altar_desecrate',
        text: '砸碎祭坛 — 受到 7 点伤害，获得 30 金币',
        outcomes: [
          { type: OutcomeType.DAMAGE, value: 7 },
          { type: OutcomeType.GAIN_GOLD, value: 30 },
          { type: OutcomeType.END_ENCOUNTER },
        ],
      },
      {
        id: 'altar_leave',
        text: '离开',
        outcomes: [
          { type: OutcomeType.END_ENCOUNTER },
        ],
      },
    ],
  }),
};

// ═══════════════════════════════════════════════════════════════
// 遭遇 2：流浪商人
// ═══════════════════════════════════════════════════════════════

export const WANDERING_MERCHANT: EncounterDef = {
  encounterId: 'wandering_merchant',
  name: '流浪商人',
  startStageId: 'merchant_main',
  stages: stageMap({
    id: 'merchant_main',
    title: '流浪商人',
    text: '一个背着沉重包裹的商人向你招手。\n"旅行者，我的货物中有你需要的强力卡牌！"',
    choices: [
      {
        id: 'merchant_buy',
        text: '"这张牌我要了" — 支付 50 金币，获得【灼烧】',
        condition: { type: ConditionType.GOLD_ABOVE, value: 50 },
        outcomes: [
          { type: OutcomeType.LOSE_GOLD, value: 50 },
          { type: OutcomeType.GAIN_CARD, cardId: 'immolate', upgraded: false },
          { type: OutcomeType.END_ENCOUNTER },
        ],
      },
      {
        id: 'merchant_bargain',
        text: '"便宜点？" — 支付 35 金币，获得【重击】',
        condition: { type: ConditionType.GOLD_ABOVE, value: 35 },
        outcomes: [
          { type: OutcomeType.LOSE_GOLD, value: 35 },
          { type: OutcomeType.GAIN_CARD, cardId: 'heavy_strike', upgraded: false },
          { type: OutcomeType.END_ENCOUNTER },
        ],
      },
      {
        id: 'merchant_rob',
        text: '抢劫商人！ — 进入战斗',
        outcomes: [
          {
            type: OutcomeType.ENTER_BATTLE,
            enemyIds: ['cultist', 'sentry'],
            battleName: '愤怒的商人 & 守卫',
          },
        ],
      },
      {
        id: 'merchant_leave',
        text: '离开',
        outcomes: [
          { type: OutcomeType.END_ENCOUNTER },
        ],
      },
    ],
  }),
};

// ═══════════════════════════════════════════════════════════════
// 遭遇 3：古老喷泉
// ═══════════════════════════════════════════════════════════════

export const ANCIENT_FOUNTAIN: EncounterDef = {
  encounterId: 'ancient_fountain',
  name: '古老喷泉',
  startStageId: 'fountain_main',
  stages: stageMap({
    id: 'fountain_main',
    title: '古老喷泉',
    text: '一座古老的喷泉静静伫立在林间空地中。\n清澈的泉水泛着微弱的蓝光，散发出治愈的气息。',
    choices: [
      {
        id: 'fountain_drink',
        text: '饮用泉水 — 回复全部生命',
        outcomes: [
          { type: OutcomeType.HEAL, value: 999 },
          { type: OutcomeType.END_ENCOUNTER },
        ],
      },
      {
        id: 'fountain_pollute',
        text: '向泉水中投掷杂物 — 获得 30 金币，但最大生命减少 5',
        outcomes: [
          { type: OutcomeType.GAIN_GOLD, value: 30 },
          { type: OutcomeType.DECREASE_MAX_HP, value: 5 },
          { type: OutcomeType.END_ENCOUNTER },
        ],
      },
      {
        id: 'fountain_leave',
        text: '离开',
        outcomes: [
          { type: OutcomeType.END_ENCOUNTER },
        ],
      },
    ],
  }),
};

/** 所有遭遇定义列表 */
export const ALL_ENCOUNTER_DEFS: EncounterDef[] = [
  MYSTERIOUS_ALTAR,
  WANDERING_MERCHANT,
  ANCIENT_FOUNTAIN,
];
