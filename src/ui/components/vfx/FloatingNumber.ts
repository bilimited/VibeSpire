import { Container, Text, TextStyle } from 'pixi.js';

/**
 * Configuration for a single floating number.
 */
export interface FloatingNumConfig {
  /** Screen X position (center of the text). */
  x: number;
  /** Screen Y position (starting point, text rises upward from here). */
  y: number;
  /** The text to display (e.g. "-12", "+5 格挡"). */
  text: string;
  /** Fill color (0xRRGGBB). */
  color: number;
  /** Font size in px. Default 24. */
  fontSize?: number;
  /** Animation duration in milliseconds. */
  duration?: number;
  /** Total vertical rise distance in px. Default 40. */
  riseDistance?: number;
}

/**
 * A single floating number that rises, fades, and self-destructs.
 *
 * Lifecycle (three phases):
 *  1. Rise (0 → 25% of duration): ease-out ascent from origin to peak
 *  2. Hold (25% → 55% of duration): pause at peak, full opacity
 *  3. Fade (55% → 100% of duration): hold at peak, alpha → 0
 */
class FloatingNumber {
  private display: Text;
  private elapsedMs = 0;
  private duration: number;
  private startY: number;
  private riseDistance: number;

  private readonly RISE_END = 0.25;
  private readonly FADE_START = 0.55;

  constructor(cfg: FloatingNumConfig, container: Container) {
    this.duration = cfg.duration ?? 700;
    this.startY = cfg.y;
    this.riseDistance = cfg.riseDistance ?? 40;

    const style = new TextStyle({
      fontFamily: 'Arial, sans-serif',
      fontSize: cfg.fontSize ?? 24,
      fontWeight: 'bold',
      fill: cfg.color,
      stroke: { color: 0x000000, width: 3 },
      align: 'center',
    });

    this.display = new Text({ text: cfg.text, style });
    this.display.anchor.set(0.5);
    this.display.x = cfg.x;
    this.display.y = cfg.y;
    this.display.alpha = 1;
    container.addChild(this.display);
  }

  /**
   * Advance one frame. Returns `true` if still alive, `false` when expired
   * (caller should remove from active list).
   */
  update(deltaMs: number): boolean {
    this.elapsedMs += deltaMs;
    const t = this.elapsedMs / this.duration;

    // Y: ease-out rise during first phase, then hold at peak
    if (t <= this.RISE_END) {
      const rt = t / this.RISE_END;
      this.display.y = this.startY - this.riseDistance * (1 - (1 - rt) ** 2);
    } else {
      this.display.y = this.startY - this.riseDistance;
    }

    // Alpha: full during rise + hold, then fade
    if (t > this.FADE_START) {
      this.display.alpha = Math.max(0, 1 - (t - this.FADE_START) / (1 - this.FADE_START));
    }

    if (this.elapsedMs >= this.duration) {
      this.display.removeFromParent();
      this.display.destroy();
      return false;
    }
    return true;
  }
}

/**
 * Manages all active floating numbers in the battle UI.
 *
 * Usage:
 *   const fxLayer = new Container();
 *   scene.container.addChild(fxLayer);         // topmost layer
 *   const mgr = new FloatingNumberManager(fxLayer);
 *   mgr.spawn({ x: 300, y: 200, text: '-6', color: 0xff4444 });
 *
 *   // In ticker:
 *   mgr.update();  // advances all active numbers, removes expired ones
 */
export class FloatingNumberManager {
  private numbers: FloatingNumber[] = [];
  private container: Container;

  constructor(container: Container) {
    this.container = container;
  }

  /** Spawn a floating number with the given config. */
  spawn(cfg: FloatingNumConfig): void {
    this.numbers.push(new FloatingNumber(cfg, this.container));
  }

  /**
   * Convenience: spawn a red damage number.
   * Larger hits get bigger text, longer duration, and higher rise.
   */
  spawnDamage(x: number, y: number, amount: number): void {
    const isHeavy = amount >= 15;
    this.spawn({
      x,
      y: y - 30,
      text: `-${amount}`,
      color: isHeavy ? 0xff2222 : 0xff5555,
      fontSize: isHeavy ? 30 : 22,
      duration: isHeavy ? 900 : 700,
      riseDistance: isHeavy ? 55 : 38,
    });
  }

  /** Convenience: spawn a blue block-gained number. */
  spawnBlock(x: number, y: number, amount: number): void {
    this.spawn({
      x,
      y: y - 30,
      text: `+${amount} 格挡`,
      color: 0x66aadd,
      fontSize: 20,
      duration: 700,
      riseDistance: 30,
    });
  }

  /** Convenience: spawn a "BLOCKED" indicator (when damage is fully absorbed by block). */
  spawnBlocked(x: number, y: number): void {
    this.spawn({
      x,
      y: y - 30,
      text: '格挡!',
      color: 0x88ccff,
      fontSize: 22,
      duration: 600,
      riseDistance: 30,
    });
  }

  /** Advance all active numbers. Call every ticker frame. */
  update(deltaMs: number): void {
    this.numbers = this.numbers.filter((n) => n.update(deltaMs));
  }

  destroy(): void {
    this.container.removeChildren().forEach((child) => child.destroy());
    this.numbers = [];
  }
}
