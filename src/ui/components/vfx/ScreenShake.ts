import type { Container } from 'pixi.js';

/**
 * Screen-shake effect for combat feedback.
 *
 * Generates continuous, chaotic-looking displacement by summing three
 * sine/cosine waves at incommensurate frequencies.  This avoids the
 * "teleporting" look of per-frame random offsets and produces a smooth,
 * violent rattle that resembles real camera shake.
 *
 * When a new shake is triggered while one is already active, the
 * stronger of the two wins (max intensity, max duration) so weak
 * shakes never override heavy ones.
 *
 * Usage:
 *   const shake = new ScreenShake(scene.container);
 *   shake.trigger(8, 15);  // 8px intensity, 15 frames
 *
 *   // In ticker:
 *   shake.update();
 */
export class ScreenShake {
  private target: Container;
  private originX: number;
  private originY: number;

  private intensity = 0;
  private durationMs = 0;
  private elapsedMs = 0;

  constructor(target: Container) {
    this.target = target;
    this.originX = target.x;
    this.originY = target.y;
  }

  /** Whether a shake is currently active. */
  get isActive(): boolean {
    return this.elapsedMs < this.durationMs;
  }

  /**
   * Trigger a shake. If already shaking, the stronger shake wins:
   * intensity = max(current, new), duration = max(current remaining, new).
   *
   * @param intensity  Max pixel offset in either axis.
   * @param durationMs Number of milliseconds the shake lasts.
   */
  trigger(intensity: number, durationMs: number): void {
    const remainingIntensity = this.isActive
      ? this.intensity * (1 - this.elapsedMs / this.durationMs) ** 2
      : 0;

    // Merge: pick the stronger of current remaining vs new
    if (intensity >= remainingIntensity) {
      this.intensity = intensity;
      this.durationMs = durationMs;
      this.elapsedMs = 0;
    }
    // else: current shake is still stronger, let it finish
  }

  /**
   * Advance one frame. Call every ticker frame.
   *
   * Uses three superimposed sine/cosine waves at incommensurate
   * frequencies to create a continuous, chaotic displacement that
   * never quite repeats — much more natural than per-frame random.
   */
  update(deltaMs: number): void {
    if (!this.isActive) {
      // Idle — ensure we're at origin (belt-and-suspenders)
      if (this.target.x !== this.originX || this.target.y !== this.originY) {
        this.target.x = this.originX;
        this.target.y = this.originY;
      }
      return;
    }

    this.elapsedMs += deltaMs;
    const t = Math.min(1, this.elapsedMs / this.durationMs);

    // Quadratic decay for a fast falloff that feels punchy
    const decay = (1 - t) ** 2;
    const current = this.intensity * decay;

    // Multi-frequency sine-wave shake.
    // Incommensurate frequencies (not integer multiples) so the
    // superposition never exactly repeats → natural, chaotic rumble.
    const e = this.elapsedMs / (1000 / 60);
    const ox =
      Math.sin(e * 0.73) * current * 0.7 +
      Math.cos(e * 1.37) * current * 0.5 +
      Math.sin(e * 2.17 + 1.3) * current * 0.3;
    const oy =
      Math.cos(e * 0.73 + 0.8) * current * 0.7 +
      Math.sin(e * 1.37 + 2.5) * current * 0.5 +
      Math.cos(e * 2.17 - 0.6) * current * 0.3;

    this.target.x = this.originX + ox;
    this.target.y = this.originY + oy;
  }

  reset(): void {
    this.elapsedMs = this.durationMs;
    this.target.x = this.originX;
    this.target.y = this.originY;
  }
}
