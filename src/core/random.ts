/**
 * Seeded PRNG using the mulberry32 algorithm.
 * Drop-in replacement for Python's random.Random.
 */
export class Random {
  private state: number;

  constructor(seed?: number) {
    this.state = seed ?? Math.floor(Math.random() * 2147483647);
  }

  /** Returns a float in [0, 1). */
  private next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns an integer in [low, high] inclusive. */
  nextInt(low: number, high: number): number {
    return Math.floor(this.next() * (high - low + 1)) + low;
  }

  /** Returns a float in [0.0, 1.0). */
  nextFloat(): number {
    return this.next();
  }

  /** Returns true with the given probability. */
  chance(probability: number): boolean {
    return this.next() < probability;
  }

  /** Returns a new shuffled copy of the array (Fisher-Yates). */
  shuffle<T>(items: T[]): T[] {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = result[i]!;
      result[i] = result[j]!;
      result[j] = tmp;
    }
    return result;
  }

  /** Picks a random element from the array. Throws on empty. */
  pick<T>(items: T[]): T {
    if (items.length === 0) throw new Error('Cannot pick from empty array');
    return items[Math.floor(this.next() * items.length)]!;
  }
}
