/**
 * Power 系统入口
 *
 * 用法：
 *   import { StrengthPower, createPowerRegistry } from './powers';
 *   const registry = createPowerRegistry();
 *   const power = registry.create('strength', 3); // → new StrengthPower(3)
 */

export { PowerRegistry } from './registry';
export {
  StrengthPower,
  VulnerablePower,
  DexterityPower,
  CannotDrawPower,
  ThornsPower,
  BarricadePower,
  FeelNoPainPower,
} from './definitions';
export { BattleScopedPower } from '../../power/base';

import { PowerRegistry } from './registry';
import { PowerDuration } from '../../power/base';
import {
  StrengthPower,
  VulnerablePower,
  DexterityPower,
  CannotDrawPower,
  ThornsPower,
  BarricadePower,
  FeelNoPainPower,
} from './definitions';

/** 创建并初始化一个包含所有通用 Power 的注册中心 */
export function createPowerRegistry(): PowerRegistry {
  const registry = new PowerRegistry();

  registry.register('strength', (amount: number) => new StrengthPower(amount));
  registry.register('vulnerable', (amount: number, duration?: PowerDuration, turns?: number) =>
    new VulnerablePower(amount, duration ?? PowerDuration.PERMANENT, turns ?? 0));
  registry.register('dexterity', (amount: number) => new DexterityPower(amount));
  registry.register('cannot_draw', (amount: number, duration?: PowerDuration, turns?: number) =>
    new CannotDrawPower(amount, duration ?? PowerDuration.PERMANENT, turns ?? 0));
  registry.register('thorns', (amount: number) => new ThornsPower(amount));
  registry.register('barricade', (amount?: number) => new BarricadePower(amount));
  registry.register('feel_no_pain', (amount: number) => new FeelNoPainPower(amount));

  return registry;
}
