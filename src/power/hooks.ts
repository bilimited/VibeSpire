/**
 * Preset Power subclasses for common buffs/debuffs.
 *
 * Usage pattern — extend Power and override the relevant hooks:
 *
 *   class StrengthPower extends Power {
 *     powerId = 'strength';
 *     name = '力量';
 *
 *     modifyDamageDealt(_ctx: GameContext, damage: number): number {
 *       return damage + this.amount;
 *     }
 *   }
 *
 *   class VulnerablePower extends Power {
 *     powerId = 'vulnerable';
 *     name = '易伤';
 *
 *     modifyDamageTaken(_ctx: GameContext, damage: number): number {
 *       return Math.floor(damage * 1.5);
 *     }
 *   }
 *
 * Full implementations live in console/battle_data.ts (Phase 5).
 */
