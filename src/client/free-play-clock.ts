import { deserialize, type GameState } from '../engine';

/** Unprocessed ticks belong to this open page and expire when it is left. */
export class FreePlayClock {
  private rate = 0;
  private last: number;
  private ticks = 0;

  constructor(private now = () => performance.now()) {
    this.last = now();
  }

  reset() {
    this.ticks = 0;
    this.last = this.now();
    this.rate = 0;
  }

  pending(): number {
    const now = this.now();
    this.ticks += (now - this.last) * this.rate / 1000;
    this.last = now;
    return this.ticks;
  }

  setRate(ticksPerSecond: number) {
    this.pending();
    this.rate = ticksPerSecond;
  }

  /** Leave excess work for the next frame or checkpoint when a tab wakes after a long absence. */
  advance(step: () => void): number {
    const count = Math.min(200, Math.floor(this.pending()));
    const deadline = this.last + 8;
    for (let i = 0; i < count; i++) {
      step();
      this.ticks--;
      if (this.now() >= deadline) break;
    }
    return this.ticks;
  }
}

export function decodeFreeSave(raw: string): GameState {
  const game: GameState & { pendingFreeTicks?: number } = deserialize(raw);
  // Older saves included unfinished work from the previous page.
  delete game.pendingFreeTicks;
  return game;
}
