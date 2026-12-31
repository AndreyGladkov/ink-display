import { describe, expect, it } from 'vitest';
import { fullScanGap, type SliceLimits, Slicer } from '../../lib/slice';

const LIMITS: SliceLimits = { slice: 25, chunk: 5, minSize: 50, maxSize: 2000 };

function fakeWork(costPerItem: number, items = Infinity) {
  let time = 0;
  let left = items;
  const sizes: number[] = [];
  return {
    clock: () => time,
    work: (size: number) => {
      if (left <= 0) return false;
      sizes.push(size);
      left -= size;
      time += size * costPerItem;
      return true;
    },
    sizes,
    elapsed: () => time,
  };
}

describe('Slicer', () => {
  it('sizes chunks to take about the chunk time', () => {
    const fake = fakeWork(0.01);
    const slicer = new Slicer(LIMITS, fake.clock);
    slicer.run(fake.work);
    expect(fake.sizes[0]).toBe(50);
    expect(fake.sizes.at(-1)).toBe(500);
  });

  it('starts no chunk that would run past the end of the slice', () => {
    const fake = fakeWork(0.01);
    const slicer = new Slicer(LIMITS, fake.clock);
    for (let slice = 0; slice < 5; slice++) {
      const start = fake.elapsed();
      slicer.run(fake.work);
      expect(fake.elapsed() - start).toBeLessThanOrEqual(LIMITS.slice);
    }
  });

  it('shrinks the chunks of work that turns out slow', () => {
    const fake = fakeWork(0.2);
    const slicer = new Slicer({ ...LIMITS, minSize: 10 }, fake.clock);
    slicer.run(fake.work);
    expect(fake.sizes.at(-1)).toBe(25);
  });

  it('keeps no chunk below the smallest size', () => {
    const fake = fakeWork(1);
    new Slicer(LIMITS, fake.clock).run(fake.work);
    expect(fake.sizes).toEqual([50]);
  });

  it('tells whether work remains', () => {
    const done = fakeWork(0.01, 120);
    expect(new Slicer(LIMITS, done.clock).run(done.work)).toBe(false);
    const more = fakeWork(0.01);
    expect(new Slicer(LIMITS, more.clock).run(more.work)).toBe(true);
  });

  it('yields to waiting input before the next chunk', () => {
    const fake = fakeWork(0.01);
    let waits = false;
    const remains = new Slicer(LIMITS, fake.clock).run(
      (size) => {
        waits = true;
        return fake.work(size);
      },
      () => waits,
    );
    expect(remains).toBe(true);
    expect(fake.sizes).toHaveLength(1);
  });
});

describe('fullScanGap', () => {
  it('keeps the usual interval after a quick scan', () => {
    expect(fullScanGap(0)).toBe(500);
    expect(fullScanGap(50)).toBe(500);
  });

  it('leaves most of the time to the page after a slow scan', () => {
    expect(fullScanGap(330)).toBe(1320);
  });

  it('never puts the next scan off for longer than three seconds', () => {
    expect(fullScanGap(5000)).toBe(3000);
  });
});
