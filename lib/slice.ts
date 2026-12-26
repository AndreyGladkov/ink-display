export interface SliceLimits {
  slice: number;
  chunk: number;
  minSize: number;
  maxSize: number;
}

// Work in the background is cut into chunks sized to take about the chunk's
// time, as their cost per item varies from page to page by an order of
// magnitude; a slice starts a chunk only while one of the size just measured
// still fits, so no slice runs past its time by more than a chunk's error.
export class Slicer {
  private size: number;

  constructor(
    private readonly limits: SliceLimits,
    private readonly clock: () => number = () => performance.now(),
  ) {
    this.size = limits.minSize;
  }

  // Runs chunks until the slice is spent or input waits; work takes the
  // number of items to do and returns whether any were left to do. Returns
  // whether work remains.
  run(work: (size: number) => boolean, inputWaits: () => boolean = () => false): boolean {
    const end = this.clock() + this.limits.slice;
    let expected = 0;
    for (let now = this.clock(); now + expected <= end; ) {
      if (inputWaits()) return true;
      const size = this.size;
      if (!work(size)) return false;
      const after = this.clock();
      const taken = after - now;
      this.size = this.resized(size, taken);
      expected = taken > 0 ? (taken * this.size) / size : 0;
      now = after;
    }
    return true;
  }

  private resized(size: number, taken: number): number {
    const { chunk, minSize, maxSize } = this.limits;
    const fitting = taken > 0 ? Math.round((size * chunk) / taken) : size * 2;
    return Math.min(maxSize, Math.max(minSize, fitting));
  }
}
