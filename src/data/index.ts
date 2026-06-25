/**
 * 游戏数据入口 — 卡牌 & Power 定义 + 注册中心
 *
 * 用法：
 *   import { createCardRegistry, createPowerRegistry } from './data';
 */

// ── 卡牌 ──
export {
  CardColor,
  CardRegistry,
  createCardRegistry,
  ImmolateEffect,
  FiendFireEffect,
  STRIKE_DEF,
  DEFEND_DEF,
  BASH_DEF,
  BURN_DEF,
} from './cards/index';

// ── Power ──
export {
  PowerRegistry,
  createPowerRegistry,
  StrengthPower,
  VulnerablePower,
  DexterityPower,
  CannotDrawPower,
  ThornsPower,
  BarricadePower,
  FeelNoPainPower,
} from './powers/index';
