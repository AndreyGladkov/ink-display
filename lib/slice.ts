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

const MIN_FULL_SCAN_GAP_MS = 500;
const MAX_FULL_SCAN_GAP_MS = 3000;
const GAP_PER_SCAN_TIME = 4;

// A site such as Reddit loads its stylesheets one by one for half a minute,
// each asking for a scan of the page; on a phone, where one takes a third of a
// second, scans at a fixed interval would hold up the loading itself.
export function fullScanGap(lastScanTook: number): number {
  return Math.min(MAX_FULL_SCAN_GAP_MS, Math.max(MIN_FULL_SCAN_GAP_MS, lastScanTook * GAP_PER_SCAN_TIME));
}
