/**
 * 敌群（EnemyGroup）定义 —— 若干敌人的组合，附带强度等级。
 *
 * EnemyGroup 是一个 class 而非纯数据，以便后续扩展子类实现
 * 随机生成、难度缩放等逻辑。
 */

// ═══════════════════════════════════════════════════════════════
// 类型定义
// ═══════════════════════════════════════════════════════════════

/** 用于静态定义敌群的纯数据 */
export interface EnemyGroupDef {
  readonly id: string;
  readonly name: string;
  /** 强度等级（1-10），用于从敌人池中筛选 */
  readonly level: number;
  /** 敌群包含的敌人 ID 列表 */
  readonly enemyIds: readonly string[];
}

// ═══════════════════════════════════════════════════════════════
// EnemyGroup 类 —— 可被子类化以支持随机生成等高级功能
// ═══════════════════════════════════════════════════════════════

export class EnemyGroup {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  readonly enemyIds: readonly string[];

  constructor(def: EnemyGroupDef) {
    this.id = def.id;
    this.name = def.name;
    this.level = def.level;
    this.enemyIds = def.enemyIds;
  }

  /** 返回该敌群中的敌人数量 */
  get size(): number {
    return this.enemyIds.length;
  }
}

// ═══════════════════════════════════════════════════════════════
// 第一章敌群定义（6 个敌群，3 个难度梯队）
// ═══════════════════════════════════════════════════════════════

/** 等级 1 — 单个敌人 */
export const CH1_EASY_01: EnemyGroupDef = {
  id: 'ch1_easy_01',
  name: '巡逻斥候',
  level: 1,
  enemyIds: ['cultist'],
};

export const CH1_EASY_02: EnemyGroupDef = {
  id: 'ch1_easy_02',
  name: '哨兵小队',
  level: 1,
  enemyIds: ['sentry'],
};

/** 等级 2 — 两个相同敌人 */
export const CH1_MED_01: EnemyGroupDef = {
  id: 'ch1_med_01',
  name: '邪教集会',
  level: 2,
  enemyIds: ['cultist', 'cultist'],
};

export const CH1_MED_02: EnemyGroupDef = {
  id: 'ch1_med_02',
  name: '双哨防线',
  level: 2,
  enemyIds: ['sentry', 'sentry'],
};

/** 等级 3 — 混合敌人 / 高血量敌人 */
export const CH1_HARD_01: EnemyGroupDef = {
  id: 'ch1_hard_01',
  name: '仪式守卫',
  level: 3,
  enemyIds: ['cultist', 'sentry'],
};

export const CH1_HARD_02: EnemyGroupDef = {
  id: 'ch1_hard_02',
  name: '失控木偶',
  level: 3,
  enemyIds: ['puppet'],
};

/** 第一章所有敌群定义 */
export const ALL_CHAPTER_1_GROUPS: EnemyGroupDef[] = [
  CH1_EASY_01,
  CH1_EASY_02,
  CH1_MED_01,
  CH1_MED_02,
  CH1_HARD_01,
  CH1_HARD_02,
];

/** 根据 EnemyGroupDef 创建 EnemyGroup 实例 */
export function createEnemyGroup(def: EnemyGroupDef): EnemyGroup {
  return new EnemyGroup(def);
}
